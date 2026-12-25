package services

import (
	"errors"
	"fmt"
	"log/slog"
	"strings"
	"trainernearme/models"
	"trainernearme/repositories"

	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/bson/primitive"
	"go.mongodb.org/mongo-driver/mongo"
)

const (
	// maxPendingMerges bounds the start-up catch-up; interrupted merges are very rare.
	maxPendingMerges = 200
	// dietMergeTries covers a meal being saved while the same day is being combined.
	dietMergeTries = 3
)

// recordMerger moves the history of a person who trained on their own into the client record
// their coach already has, so joining a coach never loses anything they logged. Every step can
// be repeated: a merge interrupted by a restart is finished by resumePending.
type recordMerger struct {
	merges     *repositories.RecordMergeRepository
	trainees   *repositories.TraineeRepository
	users      *repositories.UserRepository
	categories *repositories.CategoryRepository
	diets      *repositories.DietEntryRepository
	catalog    *CategoryService
	cleaner    *dataCleaner
}

func newRecordMerger() *recordMerger {
	return &recordMerger{
		merges:     repositories.NewRecordMergeRepository(),
		trainees:   repositories.NewTraineeRepository(),
		users:      repositories.NewUserRepository(),
		categories: repositories.NewCategoryRepository(),
		diets:      repositories.NewDietEntryRepository(),
		catalog:    NewCategoryService(),
		cleaner:    newDataCleaner(),
	}
}

// merge moves everything from one record into the other, then deletes the emptied record.
func (m *recordMerger) merge(fromID, intoID string) error {
	steps := []struct {
		name string
		run  func(fromID, intoID string) error
	}{
		{"catalog", m.mergeCatalog},
		{"workout logs", m.merges.MoveWorkoutLogs},
		{"diet", m.mergeDiet},
		{"weight", m.merges.MoveWeights},
		{"measurements", m.merges.MoveMeasurements},
		{"profile", m.mergeProfile},
	}
	for _, step := range steps {
		if err := step.run(fromID, intoID); err != nil {
			return fmt.Errorf("merge %s: %w", step.name, err)
		}
	}
	return m.cleaner.deleteTrainees([]string{fromID})
}

// catalogPlan says how one exercise catalog folds into another.
type catalogPlan struct {
	moveCategories []primitive.ObjectID
	moveExercises  map[primitive.ObjectID][]primitive.ObjectID // target category -> exercises
	remap          map[primitive.ObjectID]primitive.ObjectID   // old exercise -> matching exercise
}

type exerciseMatch struct{ name, kind string }

func matchKey(e models.Exercise) exerciseMatch {
	return exerciseMatch{strings.ToLower(strings.TrimSpace(e.Name)), models.NormalizeExerciseType(e.Type)}
}

// planCatalogMerge pairs categories by name, and inside a pair exercises by name and type. A
// pair is remapped (its history joins up); anything without a partner is moved as it is. Each
// target exercise is used once, so two different exercises never collapse into one.
func planCatalogMerge(from, into []models.Category, exercises []models.Exercise) catalogPlan {
	plan := catalogPlan{
		moveExercises: map[primitive.ObjectID][]primitive.ObjectID{},
		remap:         map[primitive.ObjectID]primitive.ObjectID{},
	}
	targetByName := map[string]primitive.ObjectID{}
	free := map[primitive.ObjectID]map[exerciseMatch][]primitive.ObjectID{}
	for _, c := range into {
		name := strings.ToLower(strings.TrimSpace(c.Name))
		if _, ok := targetByName[name]; !ok {
			targetByName[name] = c.ID
			free[c.ID] = map[exerciseMatch][]primitive.ObjectID{}
		}
	}
	targetOf := map[primitive.ObjectID]primitive.ObjectID{}
	for _, c := range from {
		if id, ok := targetByName[strings.ToLower(strings.TrimSpace(c.Name))]; ok {
			targetOf[c.ID] = id
		} else {
			plan.moveCategories = append(plan.moveCategories, c.ID)
		}
	}
	for _, e := range exercises {
		if byName, ok := free[e.CategoryID]; ok {
			byName[matchKey(e)] = append(byName[matchKey(e)], e.ID)
		}
	}
	for _, e := range exercises {
		target, ok := targetOf[e.CategoryID]
		if !ok {
			continue
		}
		if partners := free[target][matchKey(e)]; len(partners) > 0 {
			plan.remap[e.ID] = partners[0]
			free[target][matchKey(e)] = partners[1:]
			continue
		}
		plan.moveExercises[target] = append(plan.moveExercises[target], e.ID)
	}
	return plan
}

func (m *recordMerger) mergeCatalog(fromID, intoID string) error {
	// Seed first (at most once per record), so the coach's client keeps the standard catalog.
	if err := m.catalog.SeedDefaultCatalog(intoID); err != nil {
		return err
	}
	from, err := m.categories.GetCategoriesByTrainee(fromID)
	if err != nil {
		return err
	}
	into, err := m.categories.GetCategoriesByTrainee(intoID)
	if err != nil {
		return err
	}
	ids := make([]primitive.ObjectID, 0, len(from)+len(into))
	byID := map[primitive.ObjectID]models.Category{}
	for _, c := range append(append([]models.Category{}, from...), into...) {
		ids = append(ids, c.ID)
		byID[c.ID] = c
	}
	exercises, err := m.merges.ExercisesIn(ids)
	if err != nil {
		return err
	}

	plan := planCatalogMerge(from, into, exercises)
	if err := m.merges.RemapExercises(fromID, plan.remap); err != nil {
		return err
	}
	for target, exerciseIDs := range plan.moveExercises {
		if err := m.merges.MoveExercises(exerciseIDs, byID[target]); err != nil {
			return err
		}
	}
	return m.merges.MoveCategories(plan.moveCategories, intoID)
}

// mergeDiet moves whole days, and combines the days both records have.
func (m *recordMerger) mergeDiet(fromID, intoID string) error {
	shared, err := m.merges.MoveDietDays(fromID, intoID)
	if err != nil {
		return err
	}
	for _, source := range shared {
		if err := m.combineDietDay(source, intoID); err != nil {
			return err
		}
	}
	return nil
}

func (m *recordMerger) combineDietDay(source models.DietEntry, intoID string) error {
	for try := 0; try < dietMergeTries; try++ {
		done, err := m.merges.HasTakenDiet(intoID, source.Date, source.ID)
		if err != nil || done {
			return err
		}
		days, err := m.diets.GetDietEntriesByTrainee(intoID, source.Date, 1, 0)
		if err != nil {
			return err
		}
		if len(days) == 0 {
			// The coach's entry was deleted meanwhile: the day is free, so move ours as it is.
			_, err := m.merges.MoveDietDays(source.TraineeID, intoID)
			return err
		}
		entry := days[0]
		readAt := entry.UpdatedAt
		entry.Meals = combineMeals(entry.Meals, source.Meals)
		entry.Notes = joinNotes(entry.Notes, source.Notes)
		calculateMealStats(&entry)
		saved, err := m.merges.SaveCombinedDiet(entry, readAt, source.ID)
		if err != nil || saved {
			return err
		}
	}
	return errors.New("the day kept changing while its meals were combined")
}

// combineMeals adds foods to the meal of the same name (the app shows one card per meal name).
func combineMeals(base, extra []models.Meal) []models.Meal {
	out := append([]models.Meal{}, base...)
	index := make(map[string]int, len(out))
	for i, meal := range out {
		if _, ok := index[meal.Name]; !ok {
			index[meal.Name] = i
		}
	}
	for _, meal := range extra {
		if i, ok := index[meal.Name]; ok {
			out[i].Foods = append(append([]models.Food{}, out[i].Foods...), meal.Foods...)
			continue
		}
		index[meal.Name] = len(out)
		out = append(out, meal)
	}
	return out
}

func joinNotes(a, b string) string {
	switch {
	case a == "" || a == b:
		return b
	case b == "":
		return a
	}
	return a + "\n" + b
}

// mergeProfile fills only what the coach left empty; nothing the coach wrote is overwritten.
func (m *recordMerger) mergeProfile(fromID, intoID string) error {
	from, err := m.trainees.GetTraineeByID(fromID)
	if err != nil {
		return err
	}
	into, err := m.trainees.GetTraineeByID(intoID)
	if err != nil {
		return err
	}
	set := profileGaps(from, into)
	if len(set) > 0 {
		if _, err := m.trainees.UpdateFields(intoID, set); err != nil {
			return err
		}
	}
	// The photo now belongs to the coach's record: drop it here so deleting this record
	// does not delete the image.
	if photo, moved := set["image_url"]; from.ImageURL != "" && ((moved && photo == from.ImageURL) || into.ImageURL == from.ImageURL) {
		_, err = m.trainees.UpdateFields(fromID, bson.M{"image_url": ""})
	}
	return err
}

func profileGaps(from, into models.Trainee) bson.M {
	set := bson.M{}
	texts := []struct{ field, from, into string }{
		{"dob", from.DOB, into.DOB},
		{"gender", from.Gender, into.Gender},
		{"profession", from.Profession, into.Profession},
		{"phone_number", from.PhoneNumber, into.PhoneNumber},
		{"emergency_contact", from.EmergencyContact, into.EmergencyContact},
		{"goals", from.Goals, into.Goals},
		{"active_supplements", from.ActiveSupplements, into.ActiveSupplements},
		{"image_url", from.ImageURL, into.ImageURL},
	}
	for _, t := range texts {
		if t.into == "" && t.from != "" {
			set[t.field] = t.from
		}
	}
	if into.Height == 0 && from.Height > 0 {
		set["height"] = from.Height
	}
	if len(into.Activities) == 0 && len(from.Activities) > 0 {
		set["activities"] = from.Activities
	}
	if len(into.FitnessTests) == 0 && len(from.FitnessTests) > 0 {
		set["fitness_tests"] = from.FitnessTests
	}
	if into.HealthQuestionnaire == nil && from.HealthQuestionnaire != nil {
		set["health_questionnaire"] = from.HealthQuestionnaire
	}
	return set
}

// resumePending finishes merges cut short by a crash or restart. It runs before the server takes
// requests, so it never works on a record another request is still merging.
func (m *recordMerger) resumePending() error {
	pending, err := m.merges.ListPending(maxPendingMerges)
	if err != nil {
		return err
	}
	for _, p := range pending {
		if err := m.resume(p); err != nil {
			slog.Error("resume record merge failed", "trainee_id", p.FromID, "into", p.IntoID, "err", err)
			continue
		}
		slog.Info("record merge resumed", "trainee_id", p.FromID, "into", p.IntoID)
	}
	return nil
}

func (m *recordMerger) resume(p repositories.PendingMerge) error {
	user, err := m.users.FindByID(p.UserID)
	if errors.Is(err, mongo.ErrNoDocuments) {
		// The account is gone, and with it the right to keep what it logged.
		return m.cleaner.deleteTrainees([]string{p.FromID})
	}
	if err != nil {
		return err
	}
	if user.TraineeID == p.FromID {
		// Stopped before the switch: undo, the person keeps training on their own.
		if err := m.trainees.ReleaseUser(p.IntoID, p.UserID); err != nil {
			return err
		}
		return m.merges.Abort(p, user.Email)
	}
	_, err = m.trainees.GetTraineeByID(p.IntoID)
	if errors.Is(err, mongo.ErrNoDocuments) {
		// The coach deleted the client meanwhile: give the person their own record back.
		if err := m.merges.Abort(p, user.Email); err != nil {
			return err
		}
		_, err := m.users.LinkTrainee(p.UserID, p.FromID, "")
		return err
	}
	if err != nil {
		return err
	}
	return m.merge(p.FromID, p.IntoID)
}

// ResumeRecordMerges is the start-up entry point (see cmd/main.go).
func ResumeRecordMerges() error { return newRecordMerger().resumePending() }
