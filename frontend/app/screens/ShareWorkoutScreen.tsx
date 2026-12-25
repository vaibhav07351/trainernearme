import React, { useCallback, useRef, useState } from 'react';
import { StyleSheet, type View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import Toast from 'react-native-toast-message';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { ErrorState } from '@/components/ErrorState';
import { LoadingState } from '@/components/LoadingState';
import { Screen } from '@/components/Screen';
import { WorkoutShareCard } from '@/components/WorkoutShareCard';
import { Spacing } from '@/constants/theme';
import { config } from '../config';
import { errorMessage } from '../services/http';
import { getProgressSummary } from '../services/progressService';
import { shareView } from '../services/shareService';
import { listWorkoutLogs } from '../services/workoutService';
import type { RootStackParamList } from '../types/navigation';
import { shortDateLabel } from '../utils/date';
import { storeLink } from '../utils/shareLinks';
import { buildWorkoutShare, workoutShareText, type WorkoutShare } from '../utils/workoutShare';

type Props = NativeStackScreenProps<RootStackParamList, 'ShareWorkout'>;

/** Preview of a day's workout picture, and the button that shares it. */
export default function ShareWorkoutScreen({ route }: Props): React.JSX.Element {
  const { traineeId, date } = route.params;
  const card = useRef<View>(null);
  const [share, setShare] = useState<WorkoutShare | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const dateLabel = shortDateLabel(date);

  const load = useCallback(async () => {
    try {
      const [logs, summary] = await Promise.all([listWorkoutLogs(traineeId, date, 100), getProgressSummary(traineeId)]);
      setShare(buildWorkoutShare(logs, summary.recent_prs, date));
      setLoadError(null);
    } catch (e: unknown) {
      setLoadError(errorMessage(e));
    }
  }, [traineeId, date]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  const onShare = async (current: WorkoutShare): Promise<void> => {
    setBusy(true);
    try {
      const text = workoutShareText(current, dateLabel, storeLink(config.playStoreUrl, 'workout_card'));
      if ((await shareView(card, 'Share your workout', text)) === 'copied') {
        Toast.show({ type: 'success', text1: 'Copied', text2: 'Paste it wherever you like.' });
      }
    } catch (e: unknown) {
      console.warn('workout share failed', e instanceof Error ? e.message : String(e));
      Toast.show({ type: 'error', text1: 'Could not open sharing', text2: 'Please try again.' });
    } finally {
      setBusy(false);
    }
  };

  if (!share) return loadError ? <ErrorState message={loadError} onRetry={() => void load()} /> : <LoadingState />;

  return (
    <Screen footer={<Button title="Share" icon="share-social" onPress={() => void onShare(share)} loading={busy} />}>
      <WorkoutShareCard ref={card} share={share} dateLabel={dateLabel} />
      <AppText variant="caption" tone="secondary" center style={styles.note}>
        Only what you see here is shared.
      </AppText>
    </Screen>
  );
}

const styles = StyleSheet.create({
  note: { marginTop: Spacing.medium },
});
