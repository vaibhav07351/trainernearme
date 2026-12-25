import { toLocalDate } from './date';

/** Days planned ahead. Opening the app plans the next ones, so reminders fade out for people who left. */
export const REMINDER_DAYS = 7;

export type PlannedReminder = { id: string; at: Date };

export function reminderId(date: string): string {
  return `workout-reminder-${date}`;
}

/** One reminder a day at `hour` (local time), leaving out today once trained or once the time has passed. */
export function planReminders(now: Date, hour: number, trainedToday: boolean): PlannedReminder[] {
  const plan: PlannedReminder[] = [];
  for (let day = 0; day < REMINDER_DAYS; day++) {
    const at = new Date(now.getFullYear(), now.getMonth(), now.getDate() + day, hour);
    if ((day === 0 && trainedToday) || at.getTime() <= now.getTime()) continue;
    plan.push({ id: reminderId(toLocalDate(at)), at });
  }
  return plan;
}
