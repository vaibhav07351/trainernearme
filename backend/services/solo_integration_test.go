package services

import (
	"context"
	"sync"
	"testing"

	"trainernearme/database"
	"trainernearme/models"
	"trainernearme/repositories"

	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/bson/primitive"
)

func startSolo(t *testing.T) Principal {
	t.Helper()
	client := newClient(t)
	user, err := NewSoloService().Start(client)
	if err != nil {
		t.Fatalf("start solo: %v", err)
	}
	if user.TraineeID == "" || user.TrainerID != "" || user.NeedsInvite {
		t.Fatalf("unexpected solo user: %+v", user)
	}
	return reload(t, client)
}

func insertDoc(t *testing.T, coll string, doc bson.M) primitive.ObjectID {
	t.Helper()
	id := primitive.NewObjectID()
	doc["_id"] = id
	if _, err := database.Database().Collection(coll).InsertOne(context.Background(), doc); err != nil {
		t.Fatalf("insert %s: %v", coll, err)
	}
	return id
}

func findDoc(t *testing.T, coll string, filter bson.M) bson.M {
	t.Helper()
	var doc bson.M
	if err := database.Database().Collection(coll).FindOne(context.Background(), filter).Decode(&doc); err != nil {
		t.Fatalf("find in %s: %v", coll, err)
	}
	return doc
}

func keyedLog(t *testing.T, traineeID, date string, exercise primitive.ObjectID, name string) primitive.ObjectID {
	t.Helper()
	return insertDoc(t, "workout_logs", bson.M{
		"trainee_id": traineeID, "date": date, "exercise_key": exercise.Hex(),
		"workouts": bson.A{bson.M{"exercise": name, "exercise_id": exercise, "sets": 1, "reps": bson.A{5}, "weight": bson.A{60.0}}},
	})
}

func dietDay(meal, food string, calories float64) []models.Meal {
	return []models.Meal{{Name: meal, Foods: []models.Food{{Name: food, Quantity: 1, Units: "serving", Calories: calories}}}}
}

func inviteFor(t *testing.T, trainer Principal) (string, string) {
	t.Helper()
	traineeID := newTrainee(t, trainer)
	invite, err := NewInviteService().CreateInvite(trainer, traineeID)
	if err != nil {
		t.Fatal(err)
	}
	return traineeID, invite.Code
}

func TestIntegrationSoloStartIsSafeToRepeat(t *testing.T) {
	freshDB(t)
	client := newClient(t)
	var wg sync.WaitGroup
	errs := make(chan error, 6)
	for i := 0; i < 6; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			_, err := NewSoloService().Start(client)
			errs <- err
		}()
	}
	wg.Wait()
	close(errs)
	for err := range errs {
		if err != nil {
			t.Fatalf("concurrent start: %v", err)
		}
	}
	if n := countDocs(t, "trainees", bson.M{"user_id": client.UserID}); n != 1 {
		t.Fatalf("records = %d, want 1", n)
	}
	solo := reload(t, client)
	if n := countDocs(t, "categories", bson.M{"trainee_id": solo.TraineeID}); n != int64(len(defaultCatalog)) {
		t.Fatalf("categories = %d, want %d", n, len(defaultCatalog))
	}
	if _, err := NewSoloService().Start(newTrainer(t)); !IsKind(err, KindForbidden) {
		t.Fatalf("trainer start solo: %v, want forbidden", err)
	}
}

func TestIntegrationSoloHealsHalfFinishedStart(t *testing.T) {
	freshDB(t)
	client := newClient(t)
	id, err := repositories.NewTraineeRepository().CreateTrainee(models.Trainee{Name: "Half", UserID: client.UserID})
	if err != nil {
		t.Fatal(err)
	}
	user, err := NewSoloService().Start(client)
	if err != nil || user.TraineeID != id {
		t.Fatalf("start = %+v, %v; want the existing record %s", user, err, id)
	}
}

func TestIntegrationSoloOwnsRecord(t *testing.T) {
	freshDB(t)
	solo := startSolo(t)
	svc := NewTraineeService()
	tests := []models.FitnessTest{{Date: "2026-12-01", Category: "Strength", Test: "Push-ups", Result1: "20"}}
	if err := svc.UpdateTrainee(solo, solo.TraineeID, models.TraineeInput{FitnessTests: &tests}); err != nil {
		t.Fatalf("solo fitness tests: %v", err)
	}
	if got, err := svc.GetTrainee(solo, solo.TraineeID); err != nil || len(got.FitnessTests) != 1 {
		t.Fatalf("fitness tests not saved: %+v, %v", got.FitnessTests, err)
	}
	if _, err := svc.GetTrainee(newTrainer(t), solo.TraineeID); !IsKind(err, KindForbidden) {
		t.Fatalf("a trainer read a solo record: %v", err)
	}
	// A trainer without a key must not match the empty trainer_id either.
	if canAccessTrainee(Principal{Role: models.RoleTrainer}, models.Trainee{ID: solo.TraineeID}) {
		t.Fatal("empty trainer key matched a solo record")
	}
	if err := NewAccountService().LeaveCoach(solo); !IsKind(err, KindConflict) {
		t.Fatalf("leave coach while solo: %v, want conflict", err)
	}
	if err := svc.DeleteTrainee(solo, solo.TraineeID); !IsKind(err, KindForbidden) {
		t.Fatalf("client delete record: %v, want forbidden", err)
	}
}

func TestIntegrationDeleteSoloAccountRemovesEverything(t *testing.T) {
	freshDB(t)
	solo := startSolo(t)
	squats := exerciseNamed(t, solo.TraineeID, "Squats").ID
	keyedLog(t, solo.TraineeID, "2026-12-01", squats, "Squats")
	insertDoc(t, "progress", bson.M{"trainee_id": solo.TraineeID, "date": "2026-12-01", "weight": 80})
	if err := NewAccountService().DeleteAccount(solo); err != nil {
		t.Fatal(err)
	}
	for _, coll := range []string{"workout_logs", "progress", "categories"} {
		if n := countDocs(t, coll, bson.M{"trainee_id": solo.TraineeID}); n != 0 {
			t.Errorf("%s left behind: %d", coll, n)
		}
	}
	if n := countDocs(t, "trainees", bson.M{}); n != 0 {
		t.Errorf("trainees left behind: %d", n)
	}
	if n := countDocs(t, "users", bson.M{"_id": solo.UserID}); n != 0 {
		t.Error("user left behind")
	}
}

// soloHistory logs one of everything for a solo client and the coach's client, with clashes on
// 2026-12-02, and returns ids the assertions need.
func soloHistory(t *testing.T, solo Principal, coachRecord string) (clash, custom primitive.ObjectID) {
	t.Helper()
	mine, theirs := solo.TraineeID, coachRecord
	mySquats, coachSquats := exerciseNamed(t, mine, "Squats").ID, exerciseNamed(t, theirs, "Squats").ID
	keyedLog(t, mine, "2026-12-01", mySquats, "Squats")
	clash = keyedLog(t, mine, "2026-12-02", mySquats, "Squats")
	keyedLog(t, theirs, "2026-12-02", coachSquats, "Squats")

	legs := findDoc(t, "categories", bson.M{"trainee_id": mine, "name": "Legs"})
	custom = insertDoc(t, "exercises", bson.M{"name": "Hack Squat", "category": "Legs", "category_id": legs["_id"]})
	keyedLog(t, mine, "2026-12-03", custom, "Hack Squat")
	yoga := insertDoc(t, "categories", bson.M{"name": "Yoga", "trainee_id": mine})
	insertDoc(t, "exercises", bson.M{"name": "Crow Pose", "category": "Yoga", "category_id": yoga})

	diet := NewDietEntryService()
	coachSide := Principal{UserID: "x", Role: models.RoleTrainer, TrainerKey: findDoc(t, "trainees", bson.M{"_id": mustOID(t, theirs)})["trainer_id"].(string)}
	for _, d := range []struct {
		p     Principal
		id    string
		date  string
		meals []models.Meal
	}{
		{solo, mine, "2026-12-01", dietDay("Lunch", "Dal", 200)},
		{solo, mine, "2026-12-02", dietDay("Lunch", "Rice", 300)},
		{coachSide, theirs, "2026-12-02", dietDay("Lunch", "Paneer", 400)},
	} {
		if _, err := diet.AddDietEntry(d.p, models.DietEntryInput{TraineeID: d.id, Date: d.date, Meals: d.meals}); err != nil {
			t.Fatalf("diet %s: %v", d.date, err)
		}
	}
	for _, w := range []struct {
		id, date string
		kg       float64
	}{{mine, "2026-12-01", 80}, {mine, "2026-12-02", 81}, {theirs, "2026-12-02", 79}} {
		insertDoc(t, "progress", bson.M{"trainee_id": w.id, "date": w.date, "weight": w.kg})
		insertDoc(t, "body_measurements", bson.M{"trainee_id": w.id, "metric": "waist", "date": w.date, "value": w.kg})
	}
	return clash, custom
}

func mustOID(t *testing.T, id string) primitive.ObjectID {
	t.Helper()
	oid, err := primitive.ObjectIDFromHex(id)
	if err != nil {
		t.Fatal(err)
	}
	return oid
}

func assertMerged(t *testing.T, from, into string, clash, custom primitive.ObjectID) {
	t.Helper()
	for _, coll := range []string{"workout_logs", "diet_entries", "progress", "body_measurements", "categories"} {
		if n := countDocs(t, coll, bson.M{"trainee_id": from}); n != 0 {
			t.Errorf("%s left on the old record: %d", coll, n)
		}
	}
	if n := countDocs(t, "trainees", bson.M{"_id": mustOID(t, from)}); n != 0 {
		t.Error("old record still exists")
	}
	squats := exerciseNamed(t, into, "Squats").ID
	if n := countDocs(t, "workout_logs", bson.M{"trainee_id": into, "workouts.exercise_id": squats}); n != 3 {
		t.Errorf("squat sessions on the coach's record = %d, want 3", n)
	}
	if n := countDocs(t, "workout_logs", bson.M{"trainee_id": into, "date": "2026-12-01", "exercise_key": squats.Hex()}); n != 1 {
		t.Errorf("keyed squat log not remapped")
	}
	if doc := findDoc(t, "workout_logs", bson.M{"_id": clash}); doc["exercise_key"] != nil {
		t.Errorf("clashing log kept its key: %v", doc["exercise_key"])
	}
	legs := findDoc(t, "categories", bson.M{"trainee_id": into, "name": "Legs"})
	if doc := findDoc(t, "exercises", bson.M{"_id": custom}); doc["category_id"] != legs["_id"] {
		t.Error("custom exercise did not move to the coach's category")
	}
	if n := countDocs(t, "categories", bson.M{"trainee_id": into}); n != int64(len(defaultCatalog))+1 {
		t.Errorf("categories = %d, want the standard ones plus Yoga", n)
	}
	lunch := findDoc(t, "diet_entries", bson.M{"trainee_id": into, "date": "2026-12-02"})
	if meals := lunch["meals"].(bson.A); len(meals) != 1 || lunch["total_calories"].(float64) != 700 {
		t.Errorf("shared diet day = %d meals, %v kcal; want 1 meal, 700 kcal", len(meals), lunch["total_calories"])
	}
	for _, coll := range []string{"progress", "body_measurements"} {
		if n := countDocs(t, coll, bson.M{"trainee_id": into}); n != 2 {
			t.Errorf("%s = %d, want 2", coll, n)
		}
	}
	if w := findDoc(t, "progress", bson.M{"trainee_id": into, "date": "2026-12-02"}); w["weight"].(float64) != 79 {
		t.Errorf("coach's weigh-in was overwritten: %v", w["weight"])
	}
}

func TestIntegrationSoloJoinsCoachKeepsHistory(t *testing.T) {
	freshDB(t)
	solo := startSolo(t)
	height, goals := 172.0, "Run a 10K"
	if err := NewTraineeService().UpdateTrainee(solo, solo.TraineeID, models.TraineeInput{Height: &height, Goals: &goals}); err != nil {
		t.Fatal(err)
	}
	trainer := newTrainer(t)
	coachRecord, code := inviteFor(t, trainer)
	coachGoals := "Lose 5 kg"
	if err := NewTraineeService().UpdateTrainee(trainer, coachRecord, models.TraineeInput{Goals: &coachGoals}); err != nil {
		t.Fatal(err)
	}
	clash, custom := soloHistory(t, solo, coachRecord)

	if _, err := NewInviteService().RedeemInvite(solo, code, false); err == nil {
		t.Fatal("joined without consent")
	}
	res, err := NewInviteService().RedeemInvite(solo, code, true)
	if err != nil {
		t.Fatalf("redeem: %v", err)
	}
	if res.User.TraineeID != coachRecord || res.User.TrainerID != trainer.TrainerKey {
		t.Fatalf("linked to %+v", res.User)
	}
	assertMerged(t, solo.TraineeID, coachRecord, clash, custom)
	record, err := NewTraineeService().GetTrainee(trainer, coachRecord)
	if err != nil || record.Height != 172 || record.Goals != coachGoals {
		t.Fatalf("profile = height %v goals %q (%v); want 172 and the coach's goals", record.Height, record.Goals, err)
	}
	if _, err := NewInviteService().RedeemInvite(reload(t, solo), code, true); !IsKind(err, KindConflict) {
		t.Fatalf("second join: %v, want conflict", err)
	}
}

func TestIntegrationRedeemWithBadCodeKeepsSoloRecord(t *testing.T) {
	freshDB(t)
	solo := startSolo(t)
	_, code := inviteFor(t, newTrainer(t))
	if _, err := NewInviteService().RedeemInvite(newClient(t), code, true); err != nil {
		t.Fatal(err)
	}
	if _, err := NewInviteService().RedeemInvite(solo, code, true); err == nil {
		t.Fatal("used invite accepted")
	}
	if after := reload(t, solo); after.TraineeID != solo.TraineeID {
		t.Fatalf("record changed to %q", after.TraineeID)
	}
	if n := countDocs(t, "trainees", bson.M{"user_id": solo.UserID, "merge_into": bson.M{"$exists": false}}); n != 1 {
		t.Fatal("own record was detached")
	}
}

func TestIntegrationInterruptedMergeResumes(t *testing.T) {
	freshDB(t)
	solo := startSolo(t)
	trainer := newTrainer(t)
	coachRecord, _ := inviteFor(t, trainer)
	clash, custom := soloHistory(t, solo, coachRecord)
	m := newRecordMerger()
	p := repositories.PendingMerge{FromID: solo.TraineeID, IntoID: coachRecord, UserID: solo.UserID}

	// Stopped before the account switched: everything goes back.
	if ok, err := m.merges.Begin(p); err != nil || !ok {
		t.Fatalf("begin = %v, %v", ok, err)
	}
	if ok, err := m.trainees.ClaimForUser(coachRecord, solo.UserID, solo.Email); err != nil || !ok {
		t.Fatalf("claim = %v, %v", ok, err)
	}
	if err := ResumeRecordMerges(); err != nil {
		t.Fatal(err)
	}
	if _, err := NewAccessService().AuthorizeTrainee(reload(t, solo), solo.TraineeID); err != nil {
		t.Fatalf("own record not restored: %v", err)
	}
	if n := countDocs(t, "trainees", bson.M{"_id": mustOID(t, coachRecord), "user_id": bson.M{"$exists": true}}); n != 0 {
		t.Fatal("coach's record still claimed")
	}

	// Stopped after the switch, with half of the steps done twice: finishes, nothing doubled.
	if ok, err := m.merges.Begin(p); err != nil || !ok {
		t.Fatalf("begin = %v, %v", ok, err)
	}
	if ok, err := m.trainees.ClaimForUser(coachRecord, solo.UserID, solo.Email); err != nil || !ok {
		t.Fatalf("claim = %v, %v", ok, err)
	}
	if ok, err := m.users.SwitchTrainee(solo.UserID, solo.TraineeID, coachRecord, trainer.TrainerKey); err != nil || !ok {
		t.Fatalf("switch = %v, %v", ok, err)
	}
	for i := 0; i < 2; i++ {
		if err := m.mergeCatalog(p.FromID, p.IntoID); err != nil {
			t.Fatal(err)
		}
		if err := m.mergeDiet(p.FromID, p.IntoID); err != nil {
			t.Fatal(err)
		}
	}
	if err := ResumeRecordMerges(); err != nil {
		t.Fatal(err)
	}
	assertMerged(t, solo.TraineeID, coachRecord, clash, custom)
	if pending, err := m.merges.ListPending(10); err != nil || len(pending) != 0 {
		t.Fatalf("pending = %v, %v", pending, err)
	}
}

func TestIntegrationResumeWhenOneSideIsGone(t *testing.T) {
	freshDB(t)
	trainer := newTrainer(t)
	m := newRecordMerger()
	begin := func(solo Principal) repositories.PendingMerge {
		t.Helper()
		coachRecord, _ := inviteFor(t, trainer)
		p := repositories.PendingMerge{FromID: solo.TraineeID, IntoID: coachRecord, UserID: solo.UserID}
		if ok, err := m.merges.Begin(p); err != nil || !ok {
			t.Fatalf("begin = %v, %v", ok, err)
		}
		if ok, err := m.users.SwitchTrainee(solo.UserID, solo.TraineeID, coachRecord, trainer.TrainerKey); err != nil || !ok {
			t.Fatalf("switch = %v, %v", ok, err)
		}
		return p
	}
	kept, gone := startSolo(t), startSolo(t)
	keptMerge, goneMerge := begin(kept), begin(gone)
	if err := NewTraineeService().DeleteTrainee(trainer, keptMerge.IntoID); err != nil {
		t.Fatal(err)
	}
	if err := m.users.Delete(gone.UserID); err != nil {
		t.Fatal(err)
	}
	if err := ResumeRecordMerges(); err != nil {
		t.Fatal(err)
	}
	if after := reload(t, kept); after.TraineeID != kept.TraineeID || after.TrainerKey != "" {
		t.Errorf("person did not get their record back: %+v", after)
	}
	if n := countDocs(t, "trainees", bson.M{"_id": mustOID(t, goneMerge.FromID)}); n != 0 {
		t.Error("record of a deleted account kept")
	}
}

func TestPlanCatalogMerge(t *testing.T) {
	oid := primitive.NewObjectID
	mineLegs, theirLegs, yoga := oid(), oid(), oid()
	mySquat, mySquat2, theirSquat, myPlank, theirPlank, crow := oid(), oid(), oid(), oid(), oid(), oid()
	from := []models.Category{{ID: mineLegs, Name: "legs "}, {ID: yoga, Name: "Yoga"}}
	into := []models.Category{{ID: theirLegs, Name: "Legs"}}
	plan := planCatalogMerge(from, into, []models.Exercise{
		{ID: mySquat, Name: "Squat", CategoryID: mineLegs},
		{ID: mySquat2, Name: "squat", CategoryID: mineLegs},
		{ID: theirSquat, Name: "Squat", CategoryID: theirLegs, Type: models.ExerciseWeightReps},
		{ID: myPlank, Name: "Plank", CategoryID: mineLegs},
		{ID: theirPlank, Name: "Plank", CategoryID: theirLegs, Type: models.ExerciseTime},
		{ID: crow, Name: "Crow", CategoryID: yoga},
	})
	if len(plan.remap) != 1 || plan.remap[mySquat] != theirSquat {
		t.Errorf("remap = %v, want only the first squat", plan.remap)
	}
	// The second squat has no partner left, and a timed plank is not a weighted one.
	if got := plan.moveExercises[theirLegs]; len(got) != 2 || got[0] != mySquat2 || got[1] != myPlank {
		t.Errorf("moved exercises = %v", got)
	}
	if len(plan.moveCategories) != 1 || plan.moveCategories[0] != yoga {
		t.Errorf("moved categories = %v", plan.moveCategories)
	}
}

func TestCombineMealsAndNotes(t *testing.T) {
	base := dietDay("Lunch", "Dal", 200)
	got := combineMeals(base, append(dietDay("Lunch", "Rice", 300), dietDay("Dinner", "Roti", 100)...))
	if len(got) != 2 || len(got[0].Foods) != 2 || got[1].Name != "Dinner" {
		t.Errorf("meals = %+v", got)
	}
	if len(base[0].Foods) != 1 {
		t.Error("input was modified")
	}
	for _, c := range []struct{ a, b, want string }{{"", "x", "x"}, {"x", "", "x"}, {"x", "x", "x"}, {"x", "y", "x\ny"}} {
		if got := joinNotes(c.a, c.b); got != c.want {
			t.Errorf("joinNotes(%q, %q) = %q, want %q", c.a, c.b, got, c.want)
		}
	}
}
