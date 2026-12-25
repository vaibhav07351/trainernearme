import { REMINDER_DAYS, planReminders, reminderId } from '../app/utils/reminderPlan';

const ids = (now: Date, hour: number, trained = false): string[] => planReminders(now, hour, trained).map((r) => r.id);

describe('planReminders', () => {
  const morning = new Date(2026, 11, 29, 9, 30);

  it('plans one a day from today, across the new year', () => {
    const plan = planReminders(morning, 18, false);
    expect(plan).toHaveLength(REMINDER_DAYS);
    expect(plan[0].at).toEqual(new Date(2026, 11, 29, 18));
    expect(plan[6].id).toBe(reminderId('2027-01-04'));
    expect(new Set(plan.map((r) => r.id)).size).toBe(REMINDER_DAYS);
  });

  it('leaves out today once trained', () => {
    expect(ids(morning, 18, true)).not.toContain(reminderId('2026-12-29'));
    expect(ids(morning, 18, true)).toHaveLength(REMINDER_DAYS - 1);
  });

  it('leaves out today once the time has come', () => {
    expect(ids(new Date(2026, 11, 29, 18, 0), 18)[0]).toBe(reminderId('2026-12-30'));
    expect(ids(new Date(2026, 11, 29, 17, 59), 18)[0]).toBe(reminderId('2026-12-29'));
  });
});
