import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Radii, Spacing } from '@/constants/theme';
import { useTheme, useThemedStyles, type Theme } from '../app/contexts/ThemeContext';
import { buildMonthCells } from '../app/utils/calendar';
import { longDateLabel, todayLocal } from '../app/utils/date';
import { haptic } from '../app/utils/haptics';
import { AppText } from './AppText';

const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

type Props = {
  year: number;
  /** 0-11. */
  month: number;
  /** Attended dates (YYYY-MM-DD). */
  attended: ReadonlySet<string>;
  /** Called with a date when a day is tapped. Omit for a read-only grid. Future days are never tappable. */
  onToggle?: (date: string) => void;
  /** Word read out by screen readers for a filled day (default "attended"; a date picker uses "selected"). */
  markedLabel?: string;
};

/** A month calendar with attended days filled in. */
export function MonthGrid({ year, month, attended, onToggle, markedLabel = 'attended' }: Props): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const cells = buildMonthCells(year, month);
  const today = todayLocal();
  const rows: (typeof cells)[] = [];
  for (let i = 0; i < cells.length; i += 7) {
    rows.push(cells.slice(i, i + 7));
  }

  return (
    <View>
      <View style={styles.row}>
        {WEEKDAYS.map((d, i) => (
          <View key={i} style={styles.cell}>
            <AppText variant="caption" tone="muted" style={styles.weekday}>
              {d}
            </AppText>
          </View>
        ))}
      </View>
      {rows.map((row, r) => (
        <View key={r} style={styles.row}>
          {row.map((cell, c) => {
            if (!cell.date) {
              return <View key={c} style={styles.cell} />;
            }
            const date = cell.date;
            const isAttended = attended.has(date);
            const isFuture = date > today;
            const isToday = date === today;
            const tappable = !!onToggle && !isFuture;
            return (
              <View key={c} style={styles.cell}>
                <Pressable
                  disabled={!tappable}
                  onPress={() => {
                    haptic(isAttended ? 'select' : 'success');
                    onToggle?.(date);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`${longDateLabel(date)}${isAttended ? `, ${markedLabel}` : ''}${isToday ? ', today' : ''}`}
                  accessibilityState={{ selected: isAttended, disabled: !tappable }}
                  style={({ pressed }) => [
                    styles.day,
                    isAttended ? styles.dayAttended : null,
                    isToday ? styles.dayToday : null,
                    isFuture ? styles.dayFuture : null,
                    pressed ? styles.dayPressed : null,
                  ]}
                >
                  <AppText
                    variant="label"
                    style={{ color: isAttended ? colors.onTint : isFuture ? colors.textMuted : colors.text }}
                  >
                    {cell.day}
                  </AppText>
                </Pressable>
              </View>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
    },
    cell: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 3,
    },
    weekday: {
      fontWeight: '600',
      marginBottom: Spacing.xs,
    },
    day: {
      width: 40,
      height: 40,
      borderRadius: Radii.pill,
      alignItems: 'center',
      justifyContent: 'center',
    },
    dayAttended: {
      backgroundColor: colors.tint,
    },
    dayToday: {
      borderWidth: 2,
      borderColor: colors.accent,
    },
    dayFuture: {
      opacity: 0.45,
    },
    dayPressed: {
      transform: [{ scale: 0.92 }],
    },
  });
