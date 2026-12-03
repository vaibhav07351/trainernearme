import React, { useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import Toast from 'react-native-toast-message';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { IconBadge } from '@/components/IconBadge';
import { Spacing } from '@/constants/theme';
import { config } from '../app/config';
import { useAppUpdates, type CheckOutcome } from '../app/contexts/AppUpdatesContext';
import { runningPatchLabel } from '../app/services/updateService';

function outcomeText(outcome: CheckOutcome): string {
  switch (outcome.kind) {
    case 'restarting':
      return 'Installing the latest fix...';
    case 'store':
      return `Version ${outcome.latest} is on Google Play.`;
    case 'current':
      return "You're on the latest version.";
    case 'offline':
      return "Couldn't check. Try again when you're online.";
  }
}

/** Account > About: which version is running, and a button to look for updates right now. */
export function CheckForUpdatesCard(): React.JSX.Element {
  const { checkNow } = useAppUpdates();
  const [checking, setChecking] = useState(false);
  const [outcome, setOutcome] = useState<CheckOutcome | null>(null);
  const patch = runningPatchLabel();

  const onCheck = async (): Promise<void> => {
    setChecking(true);
    setOutcome(null);
    try {
      setOutcome(await checkNow());
    } catch (e: unknown) {
      Toast.show({ type: 'error', text1: 'Could not check for updates', text2: e instanceof Error ? e.message : String(e) });
    } finally {
      setChecking(false);
    }
  };

  const openPlay = (): void => {
    Linking.openURL(config.playStoreUrl).catch((e: unknown) => {
      Toast.show({ type: 'error', text1: 'Could not open Google Play', text2: e instanceof Error ? e.message : String(e) });
    });
  };

  return (
    <Card style={styles.card}>
      <View style={styles.head}>
        <IconBadge name="phone-portrait-outline" tone="neutral" size={40} />
        <View style={styles.body}>
          <AppText variant="subheading">App version</AppText>
          <AppText variant="caption" tone="secondary" selectable>
            {patch ? `TrainerNearMe ${config.appVersion} (${patch})` : `TrainerNearMe ${config.appVersion}`}
          </AppText>
        </View>
      </View>
      {outcome ? (
        <AppText variant="caption" tone="secondary" accessibilityLiveRegion="polite">
          {outcomeText(outcome)}
        </AppText>
      ) : null}
      {outcome?.kind === 'store' ? (
        <Button title="Update on Google Play" icon="logo-google-playstore" size="small" onPress={openPlay} />
      ) : (
        <Button
          title="Check for updates"
          icon="refresh-outline"
          variant="secondary"
          size="small"
          loading={checking}
          disabled={checking || outcome?.kind === 'restarting'}
          onPress={() => void onCheck()}
        />
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: Spacing.small,
    marginBottom: Spacing.small,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.medium,
  },
  body: {
    flex: 1,
    minWidth: 0,
  },
});
