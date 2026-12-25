import { summarizeMetrics } from '../constants/activityFields';
import { expertiseLabel } from '../constants/expertise';
import type { PREvent } from '../types/progress';
import type { ExerciseType, SetEntry, WorkoutLog } from '../types/workout';
import { estimatedOneRM, formatNumber, formatSet } from './exerciseFormat';
import { entriesOf } from './sets';

/** Rows that fit on the picture; the rest is counted ("+3 more"). */
export const SHARE_CARD_ROWS = 6;

export type ShareRow = { key: string; name: string; detail: string; record: boolean };
export type ShareStat = { value: string; label: string };
export type WorkoutShare = { rows: ShareRow[]; more: number; stats: ShareStat[]; records: number };

/** The set worth showing: the heaviest effort for lifts, otherwise the most reps, distance or time. */
function bestSet(type: ExerciseType, entries: SetEntry[]): SetEntry | null {
  const score = (e: SetEntry): number => {
    switch (type) {
      case 'reps':
        return e.reps + e.weight_kg / 1000;
      case 'distance_time':
        return (e.distance_m ?? 0) * 1e6 + (e.duration_s ?? 0);
      case 'time':
        return e.duration_s ?? 0;
      default:
        return estimatedOneRM(e.weight_kg, e.reps);
    }
  };
  return entries.reduce<SetEntry | null>((best, e) => (!best || score(e) > score(best) ? e : best), null);
}

const kilos = (kg: number): string => (kg >= 1000 ? `${formatNumber(kg / 1000)} t` : `${formatNumber(kg, 0)} kg`);

/** What the share picture says about one day. `prs` may cover more days; only that day's count. */
export function buildWorkoutShare(logs: WorkoutLog[], prs: PREvent[], date: string): WorkoutShare {
  const recordIds = new Set(prs.filter((p) => p.date === date).map((p) => p.exercise_id));
  const rows: ShareRow[] = [];
  let sets = 0;
  let volume = 0;
  let exercises = 0;
  let minutes = 0;

  for (const log of [...logs].sort((a, b) => a.created_at.localeCompare(b.created_at))) {
    for (const [i, w] of (log.workouts ?? []).entries()) {
      const type = w.type ?? 'weight_reps';
      const entries = entriesOf(w);
      const best = bestSet(type, entries);
      if (!best) continue;
      exercises += 1;
      sets += entries.length;
      volume += entries.reduce((sum, e) => sum + e.weight_kg * e.reps, 0);
      rows.push({
        key: `${log.id}-${i}`,
        name: w.exercise,
        detail: formatSet(type, best),
        record: !!w.exercise_id && recordIds.has(w.exercise_id),
      });
    }
    if ((log.workouts?.length ?? 0) === 0) {
      const activity = log.activity_type ?? 'other';
      minutes += log.metrics?.duration_min ?? 0;
      rows.push({ key: log.id, name: expertiseLabel(activity), detail: summarizeMetrics(activity, log.metrics) || 'Done', record: false });
    }
  }

  const stats: ShareStat[] = [];
  if (exercises > 0) {
    stats.push({ value: String(exercises), label: exercises === 1 ? 'exercise' : 'exercises' });
    stats.push({ value: String(sets), label: sets === 1 ? 'set' : 'sets' });
  }
  if (volume > 0) stats.push({ value: kilos(volume), label: 'lifted' });
  if (minutes > 0 && stats.length < 3) stats.push({ value: String(minutes), label: 'minutes' });

  // Records first, so they are never the rows that get cut.
  const ordered = [...rows.filter((r) => r.record), ...rows.filter((r) => !r.record)];
  return {
    rows: ordered.slice(0, SHARE_CARD_ROWS),
    more: Math.max(0, ordered.length - SHARE_CARD_ROWS),
    stats,
    records: rows.filter((r) => r.record).length,
  };
}

/** The same card as text, for places that cannot take a picture. */
export function workoutShareText(share: WorkoutShare, dateLabel: string, link: string): string {
  const lines = share.rows.map((r) => `${r.name}: ${r.detail}${r.record ? ' (new record)' : ''}`);
  if (share.more > 0) lines.push(`+${share.more} more`);
  return [`My workout, ${dateLabel}`, ...lines, '', `Logged with TrainerNearMe: ${link}`].join('\n');
}
