import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Toast from 'react-native-toast-message';

import { Spacing } from '@/constants/theme';
import { useReminder } from '../app/hooks/useReminder';
import { closeReminderOffer, DEFAULT_REMINDER_HOUR, shouldOfferReminder } from '../app/services/reminderService';
import { AppText } from './AppText';
import { Button } from './Button';
import { Card } from './Card';

type Props = { trainedToday: boolean };

/** Offers reminders once, after the person has logged something. "Not now" closes it for good. */
export function ReminderOffer({ trainedToday }: Props): React.JSX.Element | null {
  const { busy, change } = useReminder();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    shouldOfferReminder()
      .then(setOpen)
      .catch((e: unknown) => console.warn('reminder offer skipped', e instanceof Error ? e.message : String(e)));
  }, []);

  const close = (): void => {
    setOpen(false);
    closeReminderOffer().catch((e: unknown) => console.warn('reminder offer not closed', e instanceof Error ? e.message : String(e)));
  };

  const accept = async (): Promise<void> => {
    if (await change(DEFAULT_REMINDER_HOUR, trainedToday)) {
      close();
      Toast.show({ type: 'success', text1: 'Reminder set for 6 pm', text2: 'Change it any time in Account.' });
    }
  };

  if (!open) return null;
  return (
    <Card style={styles.card}>
      <AppText variant="subheading">Keep your streak going?</AppText>
      <AppText variant="caption" tone="secondary" style={styles.text}>
        We can remind you at 6 pm, only on days you have not trained yet.
      </AppText>
      <View style={styles.actions}>
        <Button title="Remind me" size="small" variant="secondary" onPress={() => void accept()} loading={busy} />
        <Button title="Not now" size="small" variant="ghost" onPress={close} disabled={busy} />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { marginBottom: Spacing.small },
  text: { marginTop: 2 },
  actions: { flexDirection: 'row', gap: Spacing.small, marginTop: Spacing.small + 4 },
});
