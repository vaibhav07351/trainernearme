import React, { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { AttendanceSection } from '@/components/AttendanceSection';
import { BodyTrackerSection } from '@/components/BodyTrackerSection';
import { FeesSection } from '@/components/FeesSection';
import { OverviewSection } from '@/components/OverviewSection';
import { ProgressSummarySection } from '@/components/ProgressSummarySection';
import { SectionTabs, type SectionOption } from '@/components/SectionTabs';
import { useAuth } from '../contexts/AuthContext';
import { useThemedStyles, type Theme } from '../contexts/ThemeContext';
import { TraineeRecordProvider } from '../contexts/TraineeRecordContext';
import type { ClientSection, RootStackParamList } from '../types/navigation';
import { trainsSolo } from '../utils/account';
import AboutTraineeScreen from './AboutTraineeScreen';
import DietListScreen from './DietListScreen';
import WorkoutLogListScreen from './WorkoutLogListScreen';

/** Sections a client does not get: Overview is the trainer's, attendance and fees need a coach. */
const TRAINER_ONLY: ClientSection[] = ['overview'];
const NEEDS_COACH: ClientSection[] = ['overview', 'attendance', 'fees'];

type Props = NativeStackScreenProps<RootStackParamList, 'TraineeDetail'>;

const ALL_SECTIONS: SectionOption<ClientSection>[] = [
  { value: 'overview', label: 'Overview' },
  { value: 'workouts', label: 'Workouts' },
  { value: 'progress', label: 'Progress' },
  { value: 'weight', label: 'Body' },
  { value: 'diet', label: 'Diet' },
  { value: 'attendance', label: 'Attendance' },
  { value: 'fees', label: 'Fees' },
  { value: 'profile', label: 'Profile' },
];

/**
 * One client record: a section switcher over the client's workouts, progress, body, diet, attendance,
 * fees and profile. Used by the trainer for a client and by a client for themselves (clients do
 * not get the trainer-only Overview, and without a coach there is no attendance or fees). Sections read the record through TraineeRecordContext.
 */
export default function ClientRecordScreen({ route }: Props): React.JSX.Element {
  const { trainee, section: initial } = route.params;
  const { user } = useAuth();
  const styles = useThemedStyles(makeStyles);
  const isTrainer = user?.role === 'trainer';
  const solo = trainsSolo(user);
  const sections = useMemo(() => {
    const hidden = isTrainer ? [] : solo ? NEEDS_COACH : TRAINER_ONLY;
    return ALL_SECTIONS.filter((s) => !hidden.includes(s.value));
  }, [isTrainer, solo]);
  const [section, setSection] = useState<ClientSection>(
    initial && sections.some((s) => s.value === initial) ? initial : sections[0].value
  );

  return (
    <TraineeRecordProvider record={{ id: trainee.id, name: trainee.name }}>
      <View style={styles.root}>
        <SectionTabs options={sections} value={section} onChange={setSection} />
        <View style={styles.body}>
          {section === 'overview' ? <OverviewSection onOpenSection={setSection} /> : null}
          {section === 'workouts' ? <WorkoutLogListScreen /> : null}
          {section === 'progress' ? <ProgressSummarySection /> : null}
          {section === 'weight' ? <BodyTrackerSection /> : null}
          {section === 'diet' ? <DietListScreen /> : null}
          {section === 'attendance' ? <AttendanceSection /> : null}
          {section === 'fees' ? <FeesSection /> : null}
          {section === 'profile' ? <AboutTraineeScreen /> : null}
        </View>
      </View>
    </TraineeRecordProvider>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: colors.bg,
    },
    body: {
      flex: 1,
      minHeight: 0,
    },
  });
