import React, { useState } from 'react';
import { ActivityIndicator } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import Toast from 'react-native-toast-message';

import { useAuth } from '../app/contexts/AuthContext';
import { useTheme } from '../app/contexts/ThemeContext';
import { leaveCoach } from '../app/services/accountService';
import { errorMessage } from '../app/services/http';
import type { PublicUser } from '../app/types/auth';
import type { RootStackParamList } from '../app/types/navigation';
import { trainsSolo } from '../app/utils/account';
import { confirmAction } from '../app/utils/confirm';
import { IconBadge } from './IconBadge';
import { ListRow } from './ListRow';
import { SectionHeader } from './SectionHeader';

type Props = { user: PublicUser };

/** Account rows about coaching: the trainer's profile, or a client's link to a coach. */
export function AccountCoachingSection({ user }: Props): React.JSX.Element {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { refreshUser } = useAuth();
  const { colors } = useTheme();
  const [leaving, setLeaving] = useState(false);

  const onLeaveCoach = async (): Promise<void> => {
    const ok = await confirmAction({
      title: 'Leave your coach?',
      message:
        'Your coach keeps the record so far, including your workouts, and sees nothing new. You can then train on your own with an empty record, or join another coach.',
      confirmLabel: 'Leave coach',
      destructive: true,
    });
    if (!ok) return;
    setLeaving(true);
    try {
      await leaveCoach();
      await refreshUser();
      Toast.show({ type: 'success', text1: 'You left your coach' });
    } catch (e: unknown) {
      Toast.show({ type: 'error', text1: 'Could not leave', text2: errorMessage(e) });
    } finally {
      setLeaving(false);
    }
  };

  let row: React.JSX.Element;
  if (user.role === 'trainer') {
    row = (
      <ListRow
        leading={<IconBadge name="id-card" size={40} />}
        title="Coach profile"
        subtitle="Your photo, bio and what you coach"
        onPress={() => navigation.navigate('TrainerProfile')}
      />
    );
  } else if (trainsSolo(user)) {
    row = (
      <ListRow
        leading={<IconBadge name="people" size={40} />}
        title="Join a coach"
        subtitle="With a code from your trainer. Your history comes with you."
        onPress={() => navigation.navigate('JoinCoach')}
      />
    );
  } else {
    row = (
      <ListRow
        leading={<IconBadge name="exit-outline" tone="warning" size={40} />}
        title="Leave my coach"
        subtitle="Stop sharing new logs with your coach"
        onPress={leaving ? undefined : () => void onLeaveCoach()}
        right={leaving ? <ActivityIndicator color={colors.tint} /> : undefined}
      />
    );
  }

  return (
    <>
      <SectionHeader title="Coaching" />
      {row}
    </>
  );
}
