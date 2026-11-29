import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { SegmentedControl, type SegmentOption } from '@/components/SegmentedControl';
import { Spacing } from '@/constants/theme';
import { useThemedStyles, type Theme } from '../contexts/ThemeContext';
import AboutDetailsScreen from './AboutDetailsScreen';
import FitnessTestScreen from './FitnessTestScreen';
import HealthQuestionnaireScreen from './HealthQuestionnaireScreen';

type ProfilePart = 'about' | 'fitness' | 'health';

const PARTS: SegmentOption<ProfilePart>[] = [
  { value: 'about', label: 'About' },
  { value: 'fitness', label: 'Fitness test' },
  { value: 'health', label: 'Health' },
];

/**
 * Profile, assessments and health questionnaire of the current client record. Uses the same
 * segmented control as the app's other in-screen switches (exercise Track / History / Graph), so
 * the Profile section does not stack a second, differently styled tab bar under the section tabs.
 */
export default function AboutTraineeScreen(): React.JSX.Element {
  const styles = useThemedStyles(makeStyles);
  const [part, setPart] = useState<ProfilePart>('about');

  return (
    <View style={styles.root}>
      <View style={styles.switcher}>
        <SegmentedControl options={PARTS} value={part} onChange={setPart} accessibilityLabel="Profile section" />
      </View>
      <View style={styles.body}>
        {part === 'about' ? <AboutDetailsScreen /> : null}
        {part === 'fitness' ? <FitnessTestScreen /> : null}
        {part === 'health' ? <HealthQuestionnaireScreen /> : null}
      </View>
    </View>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: colors.bg,
    },
    switcher: {
      paddingHorizontal: Spacing.medium,
      paddingTop: Spacing.medium,
    },
    body: {
      flex: 1,
      minHeight: 0,
    },
  });
