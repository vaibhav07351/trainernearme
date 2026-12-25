import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { IconBadge } from '@/components/IconBadge';
import { Screen } from '@/components/Screen';
import { StepProgress } from '@/components/StepProgress';
import { Spacing } from '@/constants/theme';
import { useAuth } from '../contexts/AuthContext';
import { startSolo } from '../services/accountService';
import { errorMessage } from '../services/http';
import { getInstallInviteCode } from '../services/installReferrer';
import type { RootStackParamList } from '../types/navigation';

type Props = NativeStackScreenProps<RootStackParamList, 'GetStarted'>;

/**
 * A new client chooses: train alone now, or join a coach with a code. Someone who installed from
 * their coach's invite link sees the coach first, with the code already filled in.
 */
export default function GetStartedScreen({ navigation }: Props): React.JSX.Element {
  const { user, setUser, signOut } = useAuth();
  const [inviteCode, setInviteCode] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let left = false;
    void getInstallInviteCode().then((code) => {
      if (!left) setInviteCode(code);
    });
    return () => {
      left = true;
    };
  }, []);

  const onStartSolo = async (): Promise<void> => {
    setError(null);
    setBusy(true);
    try {
      await setUser(await startSolo());
    } catch (e: unknown) {
      setError(errorMessage(e));
      setBusy(false);
    }
  };

  const invited = inviteCode !== null;
  const solo = (
    <Card key="solo" style={styles.option}>
      <View style={styles.row}>
        <IconBadge name="barbell" tone={invited ? 'brand' : 'accent'} />
        <View style={styles.text}>
          <AppText variant="subheading">On my own</AppText>
          <AppText variant="caption" tone="secondary" style={styles.detail}>
            Log workouts, meals and body progress for free. Join a coach later and keep everything.
          </AppText>
        </View>
      </View>
      <Button
        title="Start training"
        variant={invited ? 'secondary' : 'primary'}
        onPress={() => void onStartSolo()}
        loading={busy}
        style={styles.action}
      />
    </Card>
  );
  const coach = (
    <Card key="coach" style={styles.option}>
      <View style={styles.row}>
        <IconBadge name="people" tone={invited ? 'accent' : 'brand'} />
        <View style={styles.text}>
          <AppText variant="subheading">{invited ? 'Your coach invited you' : 'With my coach'}</AppText>
          <AppText variant="caption" tone="secondary" style={styles.detail}>
            {invited
              ? `Code ${inviteCode} is ready. Your coach sees what you log.`
              : 'Your coach sees what you log. You need the 6-character code they sent you.'}
          </AppText>
        </View>
      </View>
      <Button
        title={invited ? 'Join my coach' : 'Enter invite code'}
        variant={invited ? 'primary' : 'secondary'}
        onPress={() => navigation.navigate('JoinCoach', inviteCode ? { code: inviteCode } : undefined)}
        disabled={busy}
        style={styles.action}
      />
    </Card>
  );

  return (
    <Screen noHeader>
      <StepProgress current={2} total={2} />
      <View style={styles.head}>
        <AppText variant="title" accessibilityRole="header">
          {`How will you train, ${user?.name?.split(' ')[0] || 'friend'}?`}
        </AppText>
      </View>
      {invited ? [coach, solo] : [solo, coach]}
      {error ? (
        <AppText tone="error" accessibilityRole="alert" style={styles.error}>
          {error}
        </AppText>
      ) : null}
      <View style={styles.footerLinks}>
        <Button title="Sign out" variant="ghost" onPress={() => void signOut()} disabled={busy} />
        <Button title="Delete account" variant="dangerGhost" onPress={() => navigation.navigate('DeleteAccount')} disabled={busy} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { marginTop: Spacing.large, marginBottom: Spacing.large },
  option: { marginBottom: Spacing.medium },
  row: { flexDirection: 'row', alignItems: 'flex-start' },
  text: { flex: 1, minWidth: 0, marginLeft: Spacing.small + 4 },
  detail: { marginTop: 2 },
  action: { marginTop: Spacing.medium },
  error: { marginBottom: Spacing.medium },
  footerLinks: { marginTop: Spacing.medium },
});
