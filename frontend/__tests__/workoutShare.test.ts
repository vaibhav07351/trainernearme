import type { PREvent } from '../app/types/progress';
import type { Workout, WorkoutLog } from '../app/types/workout';
import { formatRecord } from '../app/utils/exerciseFormat';
import { SHARE_CARD_ROWS, buildWorkoutShare, workoutShareText } from '../app/utils/workoutShare';

const DAY = '2026-12-24';

const log = (id: string, over: Partial<WorkoutLog>): WorkoutLog => ({
  id,
  trainee_id: 't1',
  date: DAY,
  created_at: `2026-12-24T10:0${id}:00Z`,
  updated_at: '',
  ...over,
});

const lift = (exercise: string, sets: [number, number][]): Workout => ({
  exercise,
  exercise_id: exercise,
  type: 'weight_reps',
  sets: sets.length,
  reps: sets.map(([, r]) => r),
  weight: sets.map(([w]) => w),
  entries: sets.map(([weight_kg, reps]) => ({ weight_kg, reps })),
});

const pr = (exercise: string, date = DAY): PREvent => ({
  trainee_id: 't1',
  date,
  exercise,
  exercise_id: exercise,
  kind: 'e1rm',
  value: 100,
  previous: 90,
});

describe('buildWorkoutShare', () => {
  it('shows the best set, the totals and that day\'s records', () => {
    const share = buildWorkoutShare(
      [
        log('1', { workouts: [lift('Row', [[40, 10]])] }),
        log('2', { workouts: [lift('Bench', [[60, 10], [80, 5], [70, 5]])] }),
      ],
      [pr('Bench'), pr('Row', '2026-12-01')],
      DAY
    );
    expect(share.rows.map((r) => [r.name, r.record])).toEqual([
      ['Bench', true],
      ['Row', false],
    ]);
    expect(share.rows[0].detail).toContain('80');
    expect(share.records).toBe(1);
    expect(share.stats).toEqual([
      { value: '2', label: 'exercises' },
      { value: '4', label: 'sets' },
      { value: '1.8 t', label: 'lifted' },
    ]);
  });

  it('counts what does not fit, and never cuts a record', () => {
    const names = Array.from({ length: SHARE_CARD_ROWS + 2 }, (_, i) => `Lift ${i}`);
    const last = names[names.length - 1];
    const share = buildWorkoutShare([log('1', { workouts: names.map((n) => lift(n, [[50, 5]])) })], [pr(last)], DAY);
    expect(share.rows).toHaveLength(SHARE_CARD_ROWS);
    expect(share.more).toBe(2);
    expect(share.rows[0].name).toBe(last);
  });

  it('covers sessions without exercises, and an empty day', () => {
    const run = buildWorkoutShare([log('1', { activity_type: 'running', metrics: { duration_min: 30, distance_km: 5 } })], [], DAY);
    expect(run.rows).toHaveLength(1);
    expect(run.stats).toEqual([{ value: '30', label: 'minutes' }]);
    expect(buildWorkoutShare([], [], DAY)).toEqual({ rows: [], more: 0, stats: [], records: 0 });
  });

  it('writes the same as text', () => {
    const share = buildWorkoutShare([log('1', { workouts: [lift('Bench', [[80, 5]])] })], [pr('Bench')], DAY);
    const text = workoutShareText(share, '24 Dec', 'https://example.com');
    expect(text).toContain('My workout, 24 Dec');
    expect(text).toMatch(/Bench: .*80.*\(new record\)/);
    expect(text).toContain('https://example.com');
  });
});

describe('formatRecord', () => {
  it('says when a weight is an estimate', () => {
    expect(formatRecord('e1rm', 93.3)).toBe('93.3 kg est. 1RM');
    expect(formatRecord('reps', 12)).not.toContain('1RM');
  });
});
