import React from 'react';
import { Ionicons } from '@expo/vector-icons';

import type { FeeSummary } from '../app/types/fees';
import type { ClientSection } from '../app/types/navigation';
import { formatRupees } from '../app/utils/money';
import { IconBadge, type IconTone } from './IconBadge';
import { ListRow } from './ListRow';

type Shortcut = {
  section: ClientSection;
  label: string;
  detail: string;
  icon: keyof typeof Ionicons.glyphMap;
  tone: IconTone;
  alert?: boolean;
};

type Props = {
  latestWeight?: number;
  /** Null for people without a coach: attendance and fees are the coach's records. */
  fees: FeeSummary | null;
  onOpen: (section: ClientSection) => void;
};

function coachShortcuts(fees: FeeSummary): Shortcut[] {
  const activePackage = fees.packages.find((p) => p.status === 'active' && p.kind === 'sessions');
  const due = fees.due_paise > 0;
  return [
    {
      section: 'attendance',
      label: 'Attendance',
      detail: activePackage ? `${activePackage.sessions_left} sessions left in ${activePackage.name}` : 'Sessions with your coach',
      icon: 'calendar',
      tone: 'accent',
    },
    {
      section: 'fees',
      label: 'Fees',
      detail: due ? `${formatRupees(fees.due_paise)} due` : 'Nothing due',
      icon: 'wallet',
      tone: due ? 'danger' : 'neutral',
      alert: due,
    },
  ];
}

/** The rows under "Your record" on a client's Today screen. */
export function ClientShortcuts({ latestWeight, fees, onOpen }: Props): React.JSX.Element {
  const shortcuts: Shortcut[] = [
    { section: 'workouts', label: 'History', detail: 'Your workouts', icon: 'barbell', tone: 'brand' },
    { section: 'diet', label: 'Meals', detail: 'Log and review your diet', icon: 'restaurant', tone: 'success' },
    { section: 'progress', label: 'Progress', detail: 'Records, trends and comparisons', icon: 'trending-up', tone: 'accent' },
    {
      section: 'weight',
      label: 'Body',
      detail: latestWeight !== undefined ? `Weight ${latestWeight} kg, measurements` : 'Weight and measurements',
      icon: 'body',
      tone: 'neutral',
    },
    ...(fees ? coachShortcuts(fees) : []),
  ];
  return (
    <>
      {shortcuts.map((s) => (
        <ListRow
          key={s.section}
          leading={<IconBadge name={s.icon} tone={s.tone} size={40} />}
          title={s.label}
          subtitle={s.detail}
          subtitleTone={s.alert ? 'error' : 'secondary'}
          accessibilityLabel={`${s.label}. ${s.detail}`}
          onPress={() => onOpen(s.section)}
        />
      ))}
    </>
  );
}
