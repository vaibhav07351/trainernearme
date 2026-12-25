import React from 'react';
import { StyleSheet, View } from 'react-native';

import { Spacing } from '@/constants/theme';
import { useReminder } from '../app/hooks/useReminder';
import { DEFAULT_REMINDER_HOUR } from '../app/services/reminderService';
import { AppText } from './AppText';
import { Card } from './Card';
import { IconBadge } from './IconBadge';
import { SegmentedControl, type SegmentOption } from './SegmentedControl';

const OPTIONS: SegmentOption<string>[] = [
  { value: 'off', label: 'Off' },
  { value: '7', label: '7 am' },
  { value: String(DEFAULT_REMINDER_HOUR), label: '6 pm' },
  { value: '21', label: '9 pm' },
];

/** Account setting: a daily nudge on days without a workout. */
export function ReminderSettingsCard(): React.JSX.Element {
  const { hour, busy, change } = useReminder();
  return (
    <Card style={styles.card}>
      <View style={styles.row}>
        <IconBadge name="notifications-outline" tone="neutral" size={40} />
        <View style={styles.text}>
          <AppText variant="subheading">Workout reminder</AppText>
          <AppText variant="caption" tone="secondary">
            {hour === null ? 'A nudge on days you have not trained yet.' : 'Only on days you have not trained yet.'}
          </AppText>
        </View>
      </View>
      <SegmentedControl
        options={OPTIONS}
        value={hour === null ? 'off' : String(hour)}
        onChange={(v) => {
          if (!busy) void change(v === 'off' ? null : Number(v));
        }}
        accessibilityLabel="Workout reminder time"
        style={styles.control}
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { marginBottom: Spacing.small + 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.small + 4 },
  text: { flex: 1, minWidth: 0 },
  control: { marginTop: Spacing.small + 4 },
});
