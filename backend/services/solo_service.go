package services

import (
	"errors"
	"log/slog"
	"time"
	"trainernearme/models"
	"trainernearme/repositories"

	"go.mongodb.org/mongo-driver/mongo"
)

// SoloService lets a client train without a coach: they own their record (trainer_id is empty)
// and can join a coach later without losing anything (see recordMerger).
type SoloService struct {
	users    *repositories.UserRepository
	trainees *repositories.TraineeRepository
	catalog  *CategoryService
}

func NewSoloService() *SoloService {
	return &SoloService{
		users:    repositories.NewUserRepository(),
		trainees: repositories.NewTraineeRepository(),
		catalog:  NewCategoryService(),
	}
}

// Start gives the calling client their own record. Repeating it, or tapping twice, returns the
// same account: one record per user is enforced by a unique index.
func (s *SoloService) Start(p Principal) (models.PublicUser, error) {
	if !p.IsClient() {
		return models.PublicUser{}, ErrForbidden("only clients can train on their own")
	}
	user, err := s.users.FindByID(p.UserID)
	if err != nil {
		return models.PublicUser{}, err
	}
	if user.TraineeID != "" {
		return toPublicUser(user), nil
	}

	now := time.Now().UTC()
	record := models.Trainee{
		Name:         user.Name,
		Email:        user.Email,
		UserID:       user.ID,
		Activities:   activitiesFromInterests(user.Interests),
		StartDate:    localDate(now, p.Location()),
		ActiveStatus: true,
		CreatedAt:    now,
		UpdatedAt:    now,
	}
	record.ID, err = s.trainees.CreateTrainee(record)
	if mongo.IsDuplicateKeyError(err) {
		// A double tap, or an earlier try that stopped before the account was linked.
		record, err = s.trainees.GetTraineeByUser(p.UserID)
	}
	if err != nil {
		return models.PublicUser{}, err
	}
	// Not linked here means another request just linked it; the account below is the answer.
	if _, err := s.users.LinkTrainee(p.UserID, record.ID, record.TrainerID); err != nil {
		return models.PublicUser{}, err
	}
	if err := s.catalog.SeedDefaultCatalog(record.ID); err != nil {
		// Seeded again on the first catalog load.
		slog.Warn("seed default catalog failed", "trainee_id", record.ID, "err", err)
	}

	user, err = s.users.FindByID(p.UserID)
	if err != nil {
		return models.PublicUser{}, err
	}
	if user.TraineeID == "" {
		return models.PublicUser{}, errors.New("the new record could not be linked to the account")
	}
	return toPublicUser(user), nil
}
