import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { MaxContentWidth, Radii, Spacing, TouchTarget } from '@/constants/theme';
import { useTheme, useThemedStyles, type Theme } from '../app/contexts/ThemeContext';
import { monthLabel, shiftMonth } from '../app/utils/calendar';
import { parseLocalDate, shortDateLabel, todayLocal } from '../app/utils/date';
import { haptic } from '../app/utils/haptics';
import { AppText } from './AppText';
import { Button } from './Button';
import { IconButton } from './IconButton';
import { MonthGrid } from './MonthGrid';

/** How far back the year list goes (dates of birth). */
const YEARS_BACK = 100;

type Props = {
  label: string;
  /** Local date YYYY-MM-DD, or '' for none. */
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  /** Shows a Clear action in the picker so an optional date can be emptied. */
  clearable?: boolean;
  error?: string;
  hint?: string;
};

/**
 * A date input that looks like the app's text fields and opens a calendar sheet. Only today and
 * earlier can be picked (the same rule as logging). Tapping the month title switches to a year
 * list, so a date of birth decades back is two taps away.
 */
export function DateField({
  label,
  value,
  onChange,
  placeholder = 'Pick a date',
  clearable,
  error,
  hint,
}: Props): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const [open, setOpen] = useState(false);
  const display = value && parseLocalDate(value) ? shortDateLabel(value) : '';

  return (
    <View style={styles.wrap}>
      <AppText variant="label" tone="secondary" style={styles.label}>
        {label}
      </AppText>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${display || 'not set'}`}
        accessibilityHint="Opens a calendar"
        style={({ pressed }) => [styles.input, error ? styles.inputError : null, pressed ? styles.inputPressed : null]}
      >
        <AppText numberOfLines={1} style={[styles.value, { color: display ? colors.text : colors.placeholder }]}>
          {display || placeholder}
        </AppText>
        <Ionicons name="calendar-outline" size={20} color={colors.textSecondary} />
      </Pressable>
      {error ? (
        <View style={styles.helperRow} accessibilityRole="alert">
          <Ionicons name="alert-circle" size={15} color={colors.danger} style={styles.helperIcon} />
          <AppText variant="caption" tone="error" style={styles.flex}>
            {error}
          </AppText>
        </View>
      ) : hint ? (
        <AppText variant="caption" tone="muted" style={styles.helper}>
          {hint}
        </AppText>
      ) : null}
      {open ? (
        <DateSheet
          title={label}
          value={value}
          clearable={clearable}
          onClose={() => setOpen(false)}
          onPick={(next) => {
            setOpen(false);
            onChange(next);
          }}
        />
      ) : null}
    </View>
  );
}

type SheetProps = {
  title: string;
  value: string;
  clearable?: boolean;
  onClose: () => void;
  onPick: (value: string) => void;
};

function DateSheet({ title, value, clearable, onClose, onPick }: SheetProps): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const today = todayLocal();
  const now = new Date();
  const start = parseLocalDate(value) ?? now;
  const [view, setView] = useState({ year: start.getFullYear(), month: start.getMonth() });
  const [pickingYear, setPickingYear] = useState(false);
  // Plain values: the React Compiler memoizes these.
  const selected: ReadonlySet<string> = new Set(value ? [value] : []);
  const atThisMonth = view.year > now.getFullYear() || (view.year === now.getFullYear() && view.month >= now.getMonth());
  const thisYear = now.getFullYear();
  const years = Array.from({ length: YEARS_BACK + 1 }, (_, i) => thisYear - i);

  return (
    <Modal transparent animationType="fade" visible onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close calendar">
        <Pressable
          style={[styles.sheet, { paddingBottom: Spacing.medium + insets.bottom }]}
          onPress={(e) => e.stopPropagation()}
          accessibilityViewIsModal
        >
          <AppText variant="heading" style={styles.sheetTitle}>
            {title}
          </AppText>
          <View style={styles.header}>
            {pickingYear ? (
              <View style={styles.headerSpacer} />
            ) : (
              <IconButton
                icon="chevron-back"
                accessibilityLabel="Previous month"
                onPress={() => setView((v) => shiftMonth(v.year, v.month, -1))}
              />
            )}
            <Pressable
              onPress={() => {
                haptic('select');
                setPickingYear((p) => !p);
              }}
              accessibilityRole="button"
              accessibilityLabel={pickingYear ? 'Back to days' : `${monthLabel(view.year, view.month)}. Choose a year`}
              style={styles.monthButton}
            >
              <AppText variant="subheading">{pickingYear ? 'Choose a year' : monthLabel(view.year, view.month)}</AppText>
              <Ionicons name={pickingYear ? 'chevron-up' : 'chevron-down'} size={16} color={colors.tint} />
            </Pressable>
            {pickingYear ? (
              <View style={styles.headerSpacer} />
            ) : (
              <IconButton
                icon="chevron-forward"
                accessibilityLabel="Next month"
                disabled={atThisMonth}
                onPress={() => setView((v) => shiftMonth(v.year, v.month, 1))}
              />
            )}
          </View>

          {pickingYear ? (
            <ScrollView style={styles.years} contentContainerStyle={styles.yearGrid}>
              {years.map((y) => {
                const isCurrent = y === view.year;
                return (
                  <Pressable
                    key={y}
                    onPress={() => {
                      haptic('select');
                      // Keep the month, but never land past the current month.
                      const month = y === now.getFullYear() ? Math.min(view.month, now.getMonth()) : view.month;
                      setView({ year: y, month });
                      setPickingYear(false);
                    }}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isCurrent }}
                    style={[styles.year, isCurrent ? styles.yearSelected : null]}
                  >
                    <AppText variant="label" style={{ color: isCurrent ? colors.onTint : colors.text }}>
                      {y}
                    </AppText>
                  </Pressable>
                );
              })}
            </ScrollView>
          ) : (
            <MonthGrid year={view.year} month={view.month} attended={selected} onToggle={onPick} markedLabel="selected" />
          )}

          <View style={styles.actions}>
            {/* Optional dates (birth, start) can be cleared; required ones get a Today shortcut. */}
            {clearable ? (
              value ? (
                <Button title="Clear" variant="dangerGhost" size="small" onPress={() => onPick('')} />
              ) : (
                <View />
              )
            ) : (
              <Button title="Today" variant="ghost" size="small" onPress={() => onPick(today)} />
            )}
            <Button title="Cancel" variant="ghost" size="small" onPress={onClose} />
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const makeStyles = ({ colors, elevation }: Theme) =>
  StyleSheet.create({
    wrap: {
      marginBottom: Spacing.medium,
      minWidth: 0,
    },
    label: {
      marginBottom: Spacing.small - 2,
    },
    input: {
      minHeight: TouchTarget + 4,
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing.small,
      borderWidth: 1.5,
      borderColor: colors.border,
      borderRadius: Radii.md,
      backgroundColor: colors.surface,
      paddingHorizontal: Spacing.medium,
    },
    inputPressed: {
      borderColor: colors.tint,
    },
    inputError: {
      borderColor: colors.danger,
    },
    value: {
      flex: 1,
      minWidth: 0,
      fontSize: 16,
    },
    helper: {
      marginTop: Spacing.xs,
    },
    helperRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      marginTop: Spacing.xs,
    },
    helperIcon: {
      marginTop: 1,
      marginRight: Spacing.xs,
    },
    flex: {
      flex: 1,
    },
    backdrop: {
      flex: 1,
      backgroundColor: colors.overlay,
      justifyContent: 'flex-end',
    },
    sheet: {
      width: '100%',
      maxWidth: MaxContentWidth,
      alignSelf: 'center',
      backgroundColor: colors.surface,
      borderTopLeftRadius: Radii.xl,
      borderTopRightRadius: Radii.xl,
      paddingHorizontal: Spacing.medium,
      paddingTop: Spacing.large,
      ...elevation(3),
    },
    sheetTitle: {
      paddingHorizontal: Spacing.small,
      marginBottom: Spacing.small,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      marginBottom: Spacing.small,
    },
    headerSpacer: {
      width: TouchTarget,
    },
    monthButton: {
      flex: 1,
      minHeight: TouchTarget,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: Spacing.xs,
    },
    years: {
      maxHeight: 280,
    },
    yearGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: Spacing.small,
      justifyContent: 'center',
      paddingBottom: Spacing.small,
    },
    year: {
      width: 76,
      height: 40,
      borderRadius: Radii.pill,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surfaceMuted,
    },
    yearSelected: {
      backgroundColor: colors.tint,
    },
    actions: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      marginTop: Spacing.small,
    },
  });
