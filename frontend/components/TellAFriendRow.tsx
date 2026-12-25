import React from 'react';
import { Ionicons } from '@expo/vector-icons';
import Toast from 'react-native-toast-message';

import { config } from '../app/config';
import { useTheme } from '../app/contexts/ThemeContext';
import { shareText } from '../app/services/shareService';
import type { UserRole } from '../app/types/auth';
import { storeLink } from '../app/utils/shareLinks';
import { IconBadge } from './IconBadge';
import { ListRow } from './ListRow';

type Props = { role: UserRole };

const COPY: Record<UserRole, { title: string; subtitle: string; message: string }> = {
  trainer: {
    title: 'Tell another trainer',
    subtitle: 'Share the app with a trainer you know',
    message: 'I manage my clients, attendance and fees with TrainerNearMe. It is free:',
  },
  client: {
    title: 'Tell a friend',
    subtitle: 'Train alone or with a coach, it is free',
    message: 'I log my workouts with TrainerNearMe. It is free:',
  },
};

/** Shares the Play Store link with a short message. */
export function TellAFriendRow({ role }: Props): React.JSX.Element {
  const { colors } = useTheme();
  const copy = COPY[role];

  const onPress = async (): Promise<void> => {
    try {
      if ((await shareText(`${copy.message} ${storeLink(config.playStoreUrl, 'friend')}`)) === 'copied') {
        Toast.show({ type: 'success', text1: 'Link copied' });
      }
    } catch (e: unknown) {
      console.warn('app share failed', e instanceof Error ? e.message : String(e));
      Toast.show({ type: 'error', text1: 'Could not open sharing' });
    }
  };

  return (
    <ListRow
      leading={<IconBadge name="gift-outline" tone="accent" size={40} />}
      title={copy.title}
      subtitle={copy.subtitle}
      onPress={() => void onPress()}
      right={<Ionicons name="share-social-outline" size={18} color={colors.textMuted} />}
    />
  );
}
