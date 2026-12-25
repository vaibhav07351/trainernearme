package services

import (
	"crypto/rand"
	"errors"
	"log/slog"
	"math/big"
	"strings"
	"time"
	"trainernearme/models"
	"trainernearme/repositories"
	"trainernearme/utils"

	"go.mongodb.org/mongo-driver/mongo"
)

const (
	inviteAlphabet  = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
	inviteCodeLen   = 6
	inviteValidity  = 7 * 24 * time.Hour
	inviteCreateTry = 3
)

type InviteService struct {
	invites  *repositories.InviteRepository
	trainees *repositories.TraineeRepository
	users    *repositories.UserRepository
	requests *repositories.CoachRequestRepository
	access   *AccessService
	merger   *recordMerger
}

func NewInviteService() *InviteService {
	return &InviteService{
		invites:  repositories.NewInviteRepository(),
		trainees: repositories.NewTraineeRepository(),
		users:    repositories.NewUserRepository(),
		requests: repositories.NewCoachRequestRepository(),
		access:   NewAccessService(),
		merger:   newRecordMerger(),
	}
}

func generateInviteCode() (string, error) {
	code := make([]byte, inviteCodeLen)
	for i := range code {
		n, err := rand.Int(rand.Reader, big.NewInt(int64(len(inviteAlphabet))))
		if err != nil {
			return "", err
		}
		code[i] = inviteAlphabet[n.Int64()]
	}
	return string(code), nil
}

// CreateInvite creates a single-use, 7-day invite for one of the trainer's clients. Any earlier
// open invite for that client stops working.
func (s *InviteService) CreateInvite(p Principal, traineeID string) (models.Invite, error) {
	trainee, err := s.access.AuthorizeTrainee(p, traineeID)
	if err != nil {
		return models.Invite{}, err
	}
	if !p.IsTrainer() {
		return models.Invite{}, ErrForbidden("only trainers can create invites")
	}
	if trainee.UserID != "" {
		return models.Invite{}, ErrConflict("already_linked", "this client has already joined the app")
	}

	if err := s.invites.InvalidateOpenForTrainee(traineeID); err != nil {
		return models.Invite{}, err
	}

	// A unique index on code rejects the (very unlikely) collision; retry with a new code.
	for attempt := 0; attempt < inviteCreateTry; attempt++ {
		code, err := generateInviteCode()
		if err != nil {
			return models.Invite{}, err
		}
		now := time.Now()
		invite, err := s.invites.Create(models.Invite{
			Code:      code,
			TraineeID: traineeID,
			TrainerID: p.TrainerKey,
			ExpiresAt: now.Add(inviteValidity),
			CreatedAt: now,
		})
		if err == nil {
			return invite, nil
		}
		if !mongo.IsDuplicateKeyError(err) {
			return models.Invite{}, err
		}
	}
	return models.Invite{}, errors.New("could not generate a unique invite code")
}

type RedeemResult struct {
	Token string            `json:"token"`
	User  models.PublicUser `json:"user"`
}

// RedeemInvite links the calling client to the trainee on the invite. It is a sequence of
// conditional writes (claim invite, then trainee, then user); if a later step fails the earlier
// ones are undone, so a failure never burns the invite or leaves a half-link. A client who has
// been training on their own brings their history along: it is merged into the coach's record.
func (s *InviteService) RedeemInvite(p Principal, code string, shareConsent bool) (*RedeemResult, error) {
	if !p.IsClient() {
		return nil, ErrForbidden("only clients can redeem invites")
	}
	if !shareConsent {
		return nil, errConsentRequired()
	}
	if p.HasCoach() {
		return nil, ErrConflict("already_linked", "you are already linked to a coach; leave your current coach first")
	}

	normalized := strings.ToUpper(strings.TrimSpace(code))
	if !validInviteCode(normalized) {
		return nil, ErrValidation("invite code must be 6 letters or digits")
	}

	invite, err := s.invites.ClaimByCode(normalized, p.UserID)
	if err != nil {
		if errors.Is(err, mongo.ErrNoDocuments) {
			return nil, ErrValidation("invalid or expired invite code")
		}
		return nil, err
	}

	if err := s.linkToCoach(p, invite); err != nil {
		s.releaseInvite(invite.ID, p.UserID)
		return nil, err
	}

	if err := recordShareConsent(s.users, p.UserID); err != nil {
		slog.Warn("record share consent failed", "user_id", p.UserID, "err", err)
	}
	if err := s.requests.CloseOtherPendingForClient(p.UserID, ""); err != nil {
		slog.Warn("close pending coach requests failed", "user_id", p.UserID, "err", err)
	}

	user, err := s.users.FindByID(p.UserID)
	if err != nil {
		return nil, err
	}
	// The coach may already have picked activities; only fill them in when empty.
	if err := s.trainees.SetActivitiesIfEmpty(invite.TraineeID, activitiesFromInterests(user.Interests)); err != nil {
		slog.Warn("seed activities from interests failed", "trainee_id", invite.TraineeID, "err", err)
	}
	token, err := issueToken(user)
	if err != nil {
		return nil, err
	}
	return &RedeemResult{Token: token, User: toPublicUser(user)}, nil
}

// linkToCoach moves the client onto the coach's record, undoing its own writes on failure.
func (s *InviteService) linkToCoach(p Principal, invite models.Invite) error {
	own := repositories.PendingMerge{FromID: p.TraineeID, IntoID: invite.TraineeID, UserID: p.UserID}
	solo := own.FromID != ""
	if solo {
		// One account can hold one record, so the client's own record is let go first.
		detached, err := s.merger.merges.Begin(own)
		if err != nil {
			return err
		}
		if !detached {
			return ErrConflict("already_linked", "your account just changed; please try again")
		}
	}
	undo := func(claimed bool) {
		if claimed {
			if err := s.trainees.ReleaseUser(invite.TraineeID, p.UserID); err != nil {
				slog.Error("redeem rollback: release trainee failed", "trainee_id", invite.TraineeID, "user_id", p.UserID, "err", err)
			}
		}
		if solo {
			if err := s.merger.merges.Abort(own, p.Email); err != nil {
				slog.Error("redeem rollback: restore own record failed", "trainee_id", own.FromID, "user_id", p.UserID, "err", err)
			}
		}
	}

	claimed, err := s.trainees.ClaimForUser(invite.TraineeID, p.UserID, p.Email)
	if err != nil || !claimed {
		undo(false)
		if err != nil {
			return err
		}
		return ErrConflict("already_linked", "this invite is no longer valid; ask your coach for a new one")
	}

	var linked bool
	if solo {
		linked, err = s.users.SwitchTrainee(p.UserID, own.FromID, invite.TraineeID, invite.TrainerID)
	} else {
		linked, err = s.users.LinkTrainee(p.UserID, invite.TraineeID, invite.TrainerID)
	}
	if err != nil || !linked {
		undo(true)
		if err != nil {
			return err
		}
		return ErrConflict("already_linked", "you are already linked to a coach")
	}

	if solo {
		// The client has joined whatever happens here; an unfinished merge is completed at the
		// next server start (ResumeRecordMerges).
		if err := s.merger.merge(own.FromID, own.IntoID); err != nil {
			slog.Error("merge own history failed; it resumes on restart", "trainee_id", own.FromID, "into", own.IntoID, "err", err)
		}
	}
	return nil
}

func (s *InviteService) releaseInvite(inviteID, userID string) {
	if err := s.invites.Release(inviteID, userID); err != nil {
		slog.Error("redeem rollback: release invite failed", "invite_id", inviteID, "user_id", userID, "err", err)
	}
}

func validInviteCode(code string) bool {
	if len(code) != inviteCodeLen {
		return false
	}
	for _, r := range code {
		if !strings.ContainsRune(inviteAlphabet, r) {
			return false
		}
	}
	return true
}

// issueToken signs a session token for a user. Claims other than user_id are informational:
// the server re-reads role and links from the database on every request.
func issueToken(user models.User) (string, error) {
	token, err := utils.GenerateAuthJWT(utils.Claims{
		Email:     user.Email,
		UserID:    user.ID,
		Role:      user.Role,
		TrainerID: user.TrainerID,
		TraineeID: user.TraineeID,
	})
	if err != nil {
		return "", errors.New("failed to generate token")
	}
	return token, nil
}
