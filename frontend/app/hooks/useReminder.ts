import { useCallback, useEffect, useState } from 'react';
import Toast from 'react-native-toast-message';

import { getReminderHour, turnOffReminder, turnOnReminder } from '../services/reminderService';

export type ReminderControl = {
  /** The hour reminders are on for; null = off. */
  hour: number | null;
  busy: boolean;
  /** Turns reminders on (asking for permission) or off with null. Resolves true when it took effect. */
  change: (hour: number | null, trainedToday?: boolean) => Promise<boolean>;
};

/** The workout reminder setting on this phone. */
export function useReminder(): ReminderControl {
  const [hour, setHour] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    getReminderHour()
      .then(setHour)
      .catch((e: unknown) => console.warn('reminder setting not read', e instanceof Error ? e.message : String(e)));
  }, []);

  const change = useCallback(async (next: number | null, trainedToday = false): Promise<boolean> => {
    setBusy(true);
    try {
      if (next === null) {
        await turnOffReminder();
      } else if (!(await turnOnReminder(next, trainedToday))) {
        Toast.show({ type: 'error', text1: 'Notifications are off', text2: 'Allow them for TrainerNearMe in your phone settings.' });
        return false;
      }
      setHour(next);
      return true;
    } catch (e: unknown) {
      console.warn('reminder not changed', e instanceof Error ? e.message : String(e));
      Toast.show({ type: 'error', text1: 'Reminder not saved', text2: 'Please try again.' });
      return false;
    } finally {
      setBusy(false);
    }
  }, []);

  return { hour, busy, change };
}
