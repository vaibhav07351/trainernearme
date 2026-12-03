import React, { useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';

import { AppText } from '@/components/AppText';
import { Spacing } from '@/constants/theme';
import { config } from '../app/config';
import { useAppUpdates, type UpdateNotice } from '../app/contexts/AppUpdatesContext';
import { useTheme } from '../app/contexts/ThemeContext';

type IconName = keyof typeof Ionicons.glyphMap;

function noticeText(notice: NonNullable<UpdateNotice>): { icon: IconName; text: string } {
  switch (notice.kind) {
    case 'critical-installing':
      return { icon: 'refresh-outline', text: 'Installing an important fix...' };
    case 'critical-waiting':
      return { icon: 'alert-circle-outline', text: 'Important fix ready. It installs when you leave this form.' };
    case 'patch-ready':
      return { icon: 'sparkles-outline', text: 'Update ready. Restart to apply.' };
    case 'store-available':
      return { icon: 'download-outline', text: `TrainerNearMe ${notice.latest} is available.` };
  }
}

/**
 * Slim bar at the very top of the app about updates: a critical fix installing, a patch ready
 * to apply on restart, or a newer version on Google Play. Renders nothing otherwise.
 */
export function UpdateBanner(): React.JSX.Element | null {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { notice, restartNow, dismissNotice } = useAppUpdates();
  const [busy, setBusy] = useState(false);

  if (!notice) {
    return null;
  }
  const { icon, text } = noticeText(notice);
  const critical = notice.kind === 'critical-installing' || notice.kind === 'critical-waiting';
  const accent = critical ? colors.warning : colors.tint;

  const run = async (work: () => Promise<void>, failure: string): Promise<void> => {
    setBusy(true);
    try {
      await work();
    } catch (e: unknown) {
      Toast.show({ type: 'error', text1: failure, text2: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <View
      accessibilityRole="alert"
      style={[styles.bar, { paddingTop: insets.top + 6, backgroundColor: colors.surface, borderBottomColor: accent }]}
    >
      <Ionicons name={icon} size={16} color={accent} />
      <AppText variant="caption" style={styles.text}>
        {text}
      </AppText>
      {notice.kind === 'critical-waiting' || notice.kind === 'patch-ready' ? (
        <BannerAction label="Restart" disabled={busy} onPress={() => run(restartNow, 'Could not restart')} />
      ) : null}
      {notice.kind === 'store-available' ? (
        <BannerAction
          label="Update"
          disabled={busy}
          onPress={() => run(() => Linking.openURL(config.playStoreUrl), 'Could not open Google Play')}
        />
      ) : null}
      {notice.kind === 'patch-ready' || notice.kind === 'store-available' ? (
        <BannerAction label="Later" disabled={busy} onPress={() => run(dismissNotice, 'Could not hide this')} />
      ) : null}
    </View>
  );
}

function BannerAction(props: { label: string; disabled: boolean; onPress: () => Promise<void> }): React.JSX.Element {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: props.disabled }}
      disabled={props.disabled}
      hitSlop={6}
      onPress={() => void props.onPress()}
      style={({ pressed }) => [styles.action, pressed || props.disabled ? styles.dimmed : null]}
    >
      <AppText variant="label" style={styles.actionText}>
        {props.label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.small,
    paddingHorizontal: Spacing.medium,
    paddingBottom: 6,
    borderBottomWidth: 1,
  },
  text: {
    flex: 1,
  },
  action: {
    minHeight: 36,
    paddingHorizontal: Spacing.small,
    justifyContent: 'center',
  },
  dimmed: {
    opacity: 0.5,
  },
  actionText: {
    textDecorationLine: 'underline',
  },
});
