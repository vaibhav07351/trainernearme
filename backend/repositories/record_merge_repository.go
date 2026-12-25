package repositories

import (
	"context"
	"errors"
	"time"
	"trainernearme/database"
	"trainernearme/models"

	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/bson/primitive"
	"go.mongodb.org/mongo-driver/mongo"
	"go.mongodb.org/mongo-driver/mongo/options"
)

// RecordMergeRepository holds the bulk writes that move one trainee record's data into another
// (a person who trained on their own joins a coach). Every write is safe to repeat.
type RecordMergeRepository struct {
	trainees   *mongo.Collection
	logs       *mongo.Collection
	diets      *mongo.Collection
	progress   *mongo.Collection
	body       *mongo.Collection
	categories *mongo.Collection
	exercises  *mongo.Collection
}

func NewRecordMergeRepository() *RecordMergeRepository {
	db := database.Database()
	return &RecordMergeRepository{
		trainees:   db.Collection("trainees"),
		logs:       db.Collection("workout_logs"),
		diets:      db.Collection("diet_entries"),
		progress:   db.Collection("progress"),
		body:       db.Collection("body_measurements"),
		categories: db.Collection("categories"),
		exercises:  db.Collection("exercises"),
	}
}

// mergeTimeout bounds one bulk write of a merge.
const mergeTimeout = 20 * time.Second

func mergeContext() (context.Context, context.CancelFunc) {
	return context.WithTimeout(context.Background(), mergeTimeout)
}

// PendingMerge is a record whose data still has to move into another one.
type PendingMerge struct {
	FromID string
	IntoID string
	UserID string
}

// Begin detaches a self-owned record from its user and marks where its data goes. Returns false
// when the record is not that user's own (already merging, or owned by a coach).
func (r *RecordMergeRepository) Begin(m PendingMerge) (bool, error) {
	oid, err := primitive.ObjectIDFromHex(m.FromID)
	if err != nil {
		return false, nil
	}
	ctx, cancel := mergeContext()
	defer cancel()
	res, err := r.trainees.UpdateOne(ctx,
		bson.M{"_id": oid, "user_id": m.UserID, "trainer_id": ""},
		bson.M{
			"$set":   bson.M{"merge_into": m.IntoID, "merge_user": m.UserID, "updated_at": time.Now().UTC()},
			"$unset": bson.M{"user_id": "", "email": ""},
		},
	)
	if err != nil {
		return false, err
	}
	return res.ModifiedCount > 0, nil
}

// Abort gives a detached record back to its user.
func (r *RecordMergeRepository) Abort(m PendingMerge, email string) error {
	oid, err := primitive.ObjectIDFromHex(m.FromID)
	if err != nil {
		return err
	}
	ctx, cancel := mergeContext()
	defer cancel()
	_, err = r.trainees.UpdateOne(ctx,
		bson.M{"_id": oid, "merge_user": m.UserID},
		bson.M{
			"$set":   bson.M{"user_id": m.UserID, "email": email, "updated_at": time.Now().UTC()},
			"$unset": bson.M{"merge_into": "", "merge_user": ""},
		},
	)
	return err
}

// ListPending returns merges that were started and not finished (oldest first).
func (r *RecordMergeRepository) ListPending(limit int) ([]PendingMerge, error) {
	ctx, cancel := mergeContext()
	defer cancel()
	cursor, err := r.trainees.Find(ctx, bson.M{"merge_into": bson.M{"$gt": ""}},
		options.Find().SetProjection(bson.M{"merge_into": 1, "merge_user": 1}).SetSort(bson.D{{Key: "_id", Value: 1}}).SetLimit(int64(limit)))
	if err != nil {
		return nil, err
	}
	var rows []struct {
		ID   primitive.ObjectID `bson:"_id"`
		Into string             `bson:"merge_into"`
		User string             `bson:"merge_user"`
	}
	if err := cursor.All(ctx, &rows); err != nil {
		return nil, err
	}
	out := make([]PendingMerge, 0, len(rows))
	for _, row := range rows {
		out = append(out, PendingMerge{FromID: row.ID.Hex(), IntoID: row.Into, UserID: row.User})
	}
	return out, nil
}

// ExercisesIn lists the exercises of the given categories, oldest first.
func (r *RecordMergeRepository) ExercisesIn(categoryIDs []primitive.ObjectID) ([]models.Exercise, error) {
	exercises := []models.Exercise{}
	if len(categoryIDs) == 0 {
		return exercises, nil
	}
	ctx, cancel := mergeContext()
	defer cancel()
	cursor, err := r.exercises.Find(ctx, bson.M{"category_id": bson.M{"$in": categoryIDs}}, options.Find().SetSort(bson.D{{Key: "_id", Value: 1}}))
	if err != nil {
		return nil, err
	}
	err = cursor.All(ctx, &exercises)
	return exercises, err
}

// MoveCategories hands categories (and so their exercises) over to another trainee.
func (r *RecordMergeRepository) MoveCategories(ids []primitive.ObjectID, traineeID string) error {
	if len(ids) == 0 {
		return nil
	}
	ctx, cancel := mergeContext()
	defer cancel()
	_, err := r.categories.UpdateMany(ctx,
		bson.M{"_id": bson.M{"$in": ids}},
		bson.M{"$set": bson.M{"trainee_id": traineeID, "updated_at": time.Now()}})
	return err
}

// MoveExercises puts exercises into another category.
func (r *RecordMergeRepository) MoveExercises(ids []primitive.ObjectID, to models.Category) error {
	if len(ids) == 0 {
		return nil
	}
	ctx, cancel := mergeContext()
	defer cancel()
	_, err := r.exercises.UpdateMany(ctx,
		bson.M{"_id": bson.M{"$in": ids}},
		bson.M{"$set": bson.M{"category_id": to.ID, "category": to.Name, "updated_at": time.Now()}})
	return err
}

// RemapExercises points a trainee's logs at the matching exercises of another catalog.
func (r *RecordMergeRepository) RemapExercises(traineeID string, remap map[primitive.ObjectID]primitive.ObjectID) error {
	if len(remap) == 0 {
		return nil
	}
	ctx, cancel := mergeContext()
	defer cancel()
	used, err := r.logs.Distinct(ctx, "workouts.exercise_id", bson.M{"trainee_id": traineeID})
	if err != nil {
		return err
	}
	writes := []mongo.WriteModel{}
	for _, v := range used {
		from, ok := v.(primitive.ObjectID)
		if !ok {
			continue
		}
		to, ok := remap[from]
		if !ok {
			continue
		}
		writes = append(writes,
			mongo.NewUpdateManyModel().
				SetFilter(bson.M{"trainee_id": traineeID, "workouts.exercise_id": from}).
				SetUpdate(bson.M{"$set": bson.M{"workouts.$[w].exercise_id": to}}).
				SetArrayFilters(options.ArrayFilters{Filters: []interface{}{bson.M{"w.exercise_id": from}}}),
			mongo.NewUpdateManyModel().
				SetFilter(bson.M{"trainee_id": traineeID, "exercise_key": from.Hex()}).
				SetUpdate(bson.M{"$set": bson.M{"exercise_key": to.Hex()}}),
		)
	}
	if len(writes) == 0 {
		return nil
	}
	_, err = r.logs.BulkWrite(ctx, writes)
	return err
}

// MoveWorkoutLogs moves every log. When both records logged the same exercise on the same day
// through the per-exercise screen, the moved one becomes a plain log: both stay visible and the
// unique (trainee, date, exercise) index holds.
func (r *RecordMergeRepository) MoveWorkoutLogs(fromID, intoID string) error {
	ctx, cancel := mergeContext()
	defer cancel()

	type keyed struct {
		ID   primitive.ObjectID `bson:"_id"`
		Date string             `bson:"date"`
		Key  string             `bson:"exercise_key"`
	}
	find := func(filter bson.M) ([]keyed, error) {
		filter["exercise_key"] = bson.M{"$gt": ""}
		cursor, err := r.logs.Find(ctx, filter, options.Find().SetProjection(bson.M{"date": 1, "exercise_key": 1}))
		if err != nil {
			return nil, err
		}
		var rows []keyed
		err = cursor.All(ctx, &rows)
		return rows, err
	}
	target, err := find(bson.M{"trainee_id": intoID})
	if err != nil {
		return err
	}
	if len(target) > 0 {
		taken := make(map[string]bool, len(target))
		for _, t := range target {
			taken[t.Date+"|"+t.Key] = true
		}
		moving, err := find(bson.M{"trainee_id": fromID})
		if err != nil {
			return err
		}
		clashes := []primitive.ObjectID{}
		for _, m := range moving {
			if taken[m.Date+"|"+m.Key] {
				clashes = append(clashes, m.ID)
			}
		}
		if len(clashes) > 0 {
			if _, err := r.logs.UpdateMany(ctx, bson.M{"_id": bson.M{"$in": clashes}}, bson.M{"$unset": bson.M{"exercise_key": ""}}); err != nil {
				return err
			}
		}
	}
	_, err = r.logs.UpdateMany(ctx, bson.M{"trainee_id": fromID}, bson.M{"$set": bson.M{"trainee_id": intoID}})
	return err
}

// MoveWeights moves weigh-ins for days the target has none; on a shared day the target's wins.
func (r *RecordMergeRepository) MoveWeights(fromID, intoID string) error {
	return moveFreeDays(r.progress, fromID, intoID, bson.M{})
}

// MoveMeasurements does the same for body measurements, one metric at a time.
func (r *RecordMergeRepository) MoveMeasurements(fromID, intoID string) error {
	ctx, cancel := mergeContext()
	defer cancel()
	metrics, err := r.body.Distinct(ctx, "metric", bson.M{"trainee_id": fromID})
	if err != nil {
		return err
	}
	for _, metric := range metrics {
		if err := moveFreeDays(r.body, fromID, intoID, bson.M{"metric": metric}); err != nil {
			return err
		}
	}
	return nil
}

// MoveDietDays moves diet entries for days the target has none and returns the entries left
// behind (days both records have), for the caller to combine.
func (r *RecordMergeRepository) MoveDietDays(fromID, intoID string) ([]models.DietEntry, error) {
	if err := moveFreeDays(r.diets, fromID, intoID, bson.M{}); err != nil {
		return nil, err
	}
	ctx, cancel := mergeContext()
	defer cancel()
	cursor, err := r.diets.Find(ctx, bson.M{"trainee_id": fromID})
	if err != nil {
		return nil, err
	}
	left := []models.DietEntry{}
	err = cursor.All(ctx, &left)
	return left, err
}

// SaveCombinedDiet stores an entry that now includes another entry's meals. The write applies
// only if the entry is unchanged since it was read and has not taken that source before, so
// neither a concurrent edit nor a repeated merge can lose or double meals.
func (r *RecordMergeRepository) SaveCombinedDiet(entry models.DietEntry, readAt time.Time, sourceID string) (bool, error) {
	oid, err := primitive.ObjectIDFromHex(entry.ID)
	if err != nil {
		return false, err
	}
	ctx, cancel := mergeContext()
	defer cancel()
	res, err := r.diets.UpdateOne(ctx,
		bson.M{"_id": oid, "updated_at": readAt, "merged_from": bson.M{"$ne": sourceID}},
		bson.M{
			"$set": bson.M{
				"meals": entry.Meals, "notes": entry.Notes,
				"total_calories": entry.TotalCalories, "total_proteins": entry.TotalProteins,
				"total_carbs": entry.TotalCarbs, "total_fats": entry.TotalFats,
				"updated_at": time.Now().UTC(),
			},
			"$push": bson.M{"merged_from": sourceID},
		})
	if err != nil {
		return false, err
	}
	return res.ModifiedCount > 0, nil
}

// HasTakenDiet reports whether a day's entry already includes the source entry's meals.
func (r *RecordMergeRepository) HasTakenDiet(traineeID, date, sourceID string) (bool, error) {
	ctx, cancel := mergeContext()
	defer cancel()
	err := r.diets.FindOne(ctx, bson.M{"trainee_id": traineeID, "date": date, "merged_from": sourceID}).Err()
	if errors.Is(err, mongo.ErrNoDocuments) {
		return false, nil
	}
	return err == nil, err
}

// moveFreeDays re-owns documents of one-per-day collections, skipping days the target already has.
func moveFreeDays(coll *mongo.Collection, fromID, intoID string, extra bson.M) error {
	ctx, cancel := mergeContext()
	defer cancel()
	where := func(traineeID string) bson.M {
		f := bson.M{"trainee_id": traineeID}
		for k, v := range extra {
			f[k] = v
		}
		return f
	}
	taken, err := coll.Distinct(ctx, "date", where(intoID))
	if err != nil {
		return err
	}
	filter := where(fromID)
	filter["date"] = bson.M{"$nin": taken}
	_, err = coll.UpdateMany(ctx, filter, bson.M{"$set": bson.M{"trainee_id": intoID}})
	return err
}
