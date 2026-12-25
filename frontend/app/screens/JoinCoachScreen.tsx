import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import Toast from 'react-native-toast-message';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Checkbox } from '@/components/Checkbox';
import { IconBadge } from '@/components/IconBadge';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import { Spacing } from '@/constants/theme';
import { useAuth } from '../contexts/AuthContext';
import { errorMessage } from '../services/http';
import { markInstallCodeUsed } from '../services/installReferrer';
import { redeemInvite } from '../services/inviteService';
import type { RootStackParamList } from '../types/navigation';
import { trainsSolo } from '../utils/account';
import { INVITE_CODE_LENGTH } from '../utils/shareLinks';

type Props = NativeStackScreenProps<RootStackParamList, 'JoinCoach'>;

/**
 * A client joins a coach with the 6-character code their trainer shares: during setup, or later
 * from Today or Account when they have been training on their own. Joining shares their logs with
 * that coach, so consent is required.
 */
export default function JoinCoachScreen({ navigation, route }: Props): React.JSX.Element {
  const { signIn, user } = useAuth();
  const solo = trainsSolo(user);
  const [code, setCode] = useState(route.params?.code ?? '');
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const normalized = code.trim().toUpperCase();
  const canJoin = normalized.length === INVITE_CODE_LENGTH && consent;

  const onJoin = async (): Promise<void> => {
    setError(null);
    setBusy(true);
    try {
      const joined = await redeemInvite(normalized, consent);
      await markInstallCodeUsed(normalized);
      await signIn(joined);
      Toast.show({ type: 'success', text1: 'You joined your coach', text2: solo ? 'Everything you logged came with you.' : undefined });
      // During setup the whole stack is swapped instead (see RootNavigator).
      if (solo) navigation.popToTop();
    } catch (e: unknown) {
      setError(errorMessage(e));
      setBusy(false);
    }
  };

  return (
    <Screen>
      <AppText tone="secondary" style={styles.lead}>
        Enter the 6-character code your trainer sent you.
        {solo ? ' Your workouts, meals and measurements move into the record your coach keeps for you.' : ''}
      </AppText>

      <TextField
        label="Invite code"
        value={code}
        onChangeText={(v) => setCode(v.replace(/[^a-zA-Z0-9]/g, '').slice(0, INVITE_CODE_LENGTH))}
        autoCapitalize="characters"
        autoCorrect={false}
        autoComplete="off"
        maxLength={INVITE_CODE_LENGTH}
        placeholder="------"
        returnKeyType="done"
        error={error ?? undefined}
        hint={`${normalized.length} of ${INVITE_CODE_LENGTH} characters`}
        style={styles.codeInput}
      />

      <Checkbox
        checked={consent}
        onChange={setConsent}
        label={
          solo
            ? 'I agree to share my workouts, meals, health answers and progress with this coach, including what I logged before joining.'
            : 'I agree to share my workouts, meals, health answers and progress with this coach.'
        }
      />

      <Button title="Join coach" onPress={() => void onJoin()} loading={busy} disabled={!canJoin} style={styles.join} />

      <Card style={styles.help}>
        <View style={styles.helpRow}>
          <IconBadge name="chatbubble-ellipses-outline" size={40} />
          <View style={styles.helpText}>
            <AppText variant="subheading">No code yet?</AppText>
            <AppText variant="caption" tone="secondary" style={styles.helpBody}>
              Ask your trainer to open your profile in TrainerNearMe and tap Invite. They can send the code on WhatsApp.
            </AppText>
          </View>
        </View>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  lead: { marginBottom: Spacing.large },
  codeInput: { fontSize: 24, fontWeight: '700', letterSpacing: 6, textAlign: 'center', minHeight: 60 },
  join: { marginTop: Spacing.small },
  help: { marginTop: Spacing.xl },
  helpRow: { flexDirection: 'row', alignItems: 'flex-start' },
  helpText: { flex: 1, minWidth: 0, marginLeft: Spacing.small + 4 },
  helpBody: { marginTop: 2 },
});
