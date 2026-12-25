import React, { useEffect, useLayoutEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import Toast from 'react-native-toast-message';

import { ActivityPicker } from '@/components/ActivityPicker';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Chip } from '@/components/Chip';
import { DateField } from '@/components/DateField';
import { ErrorState } from '@/components/ErrorState';
import { LoadingState } from '@/components/LoadingState';
import { PhotoPicker } from '@/components/PhotoPicker';
import { Screen } from '@/components/Screen';
import { SectionHeader } from '@/components/SectionHeader';
import { SwitchRow } from '@/components/SwitchRow';
import { TextField } from '@/components/TextField';
import { Spacing } from '@/constants/theme';
import { useAuth } from '../contexts/AuthContext';
import { errorMessage } from '../services/http';
import { createTrainee, deleteTrainee, getTrainee, updateTrainee } from '../services/traineeService';
import type { RootStackParamList } from '../types/navigation';
import { confirmAction } from '../utils/confirm';
import { dobToLocalDate, localDateToDob } from '../utils/date';
import { toForm, toInput, validateTrainee, type TraineeFormValues } from '../utils/traineeForm';

type Props = NativeStackScreenProps<RootStackParamList, 'TraineeForm'>;

const GENDERS = ['Female', 'Male', 'Other'];

/**
 * Add or edit a client. A client uses the same form for their own details, without the fields that
 * belong to the coach (plan, start date, active, notes, delete); those are never sent.
 */
export default function TraineeFormScreen({ navigation, route }: Props): React.JSX.Element {
  const traineeId = route.params?.traineeId;
  const { user } = useAuth();
  const own = user?.role === 'client';
  const [original, setOriginal] = useState<TraineeFormValues | undefined>(undefined);
  const [form, setForm] = useState<TraineeFormValues>(toForm());
  const [loading, setLoading] = useState(!!traineeId);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  useLayoutEffect(() => {
    navigation.setOptions({ title: own ? 'My details' : traineeId ? 'Edit client' : 'Add client' });
  }, [navigation, traineeId, own]);

  useEffect(() => {
    if (!traineeId) return;
    getTrainee(traineeId)
      .then((t) => {
        const f = toForm(t);
        setOriginal(f);
        setForm(f);
      })
      .catch((e: unknown) => setLoadError(errorMessage(e)))
      .finally(() => setLoading(false));
  }, [traineeId]);

  const set = <K extends keyof TraineeFormValues>(key: K, value: TraineeFormValues[K]): void => setForm((prev) => ({ ...prev, [key]: value }));
  const errors = touched ? validateTrainee(form) : {};

  const onSave = async (): Promise<void> => {
    setTouched(true);
    if (Object.keys(validateTrainee(form)).length > 0) {
      Toast.show({ type: 'error', text1: 'Check the highlighted fields' });
      return;
    }
    setSaving(true);
    try {
      if (traineeId) {
        const changes = toInput(form, original);
        if (Object.keys(changes).length > 0) await updateTrainee(traineeId, changes);
        Toast.show({ type: 'success', text1: own ? 'Details saved' : 'Client updated' });
        navigation.goBack();
      } else {
        const id = await createTrainee(toInput(form));
        Toast.show({ type: 'success', text1: 'Client added', text2: 'Invite them so their logs reach you.' });
        navigation.replace('TraineeDetail', { trainee: { id, name: form.name.trim() } });
      }
    } catch (e: unknown) {
      Toast.show({ type: 'error', text1: 'Not saved', text2: errorMessage(e) });
      setSaving(false);
    }
  };

  const onDelete = async (): Promise<void> => {
    if (!traineeId) return;
    const ok = await confirmAction({
      title: `Delete ${form.name}?`,
      message: 'All their workouts, meals, weight and assessments are deleted permanently. This cannot be undone.',
      confirmLabel: 'Delete client',
      destructive: true,
    });
    if (!ok) return;
    setSaving(true);
    try {
      await deleteTrainee(traineeId);
      Toast.show({ type: 'success', text1: 'Client deleted' });
      navigation.popToTop();
    } catch (e: unknown) {
      Toast.show({ type: 'error', text1: 'Not deleted', text2: errorMessage(e) });
      setSaving(false);
    }
  };

  if (loading) return <LoadingState />;
  if (loadError) return <ErrorState message={loadError} />;

  // Dates of birth are stored as DD/MM/YYYY. Older free-text values that are not a date are kept
  // until a new date is picked, and shown in the hint so nothing is lost silently.
  const dobLocal = dobToLocalDate(form.dob) ?? '';
  const dobLegacy = form.dob.trim() && !dobLocal ? form.dob.trim() : '';

  const field = (key: keyof TraineeFormValues, label: string, extra: Partial<React.ComponentProps<typeof TextField>> = {}): React.JSX.Element => (
    <TextField label={label} value={String(form[key])} onChangeText={(v) => set(key, v as never)} error={errors[key]} {...extra} />
  );

  return (
    <Screen
      footer={
        <Button
          title={traineeId ? 'Save changes' : 'Add client'}
          icon={traineeId ? 'checkmark' : 'person-add'}
          onPress={() => void onSave()}
          loading={saving}
          disabled={uploading}
        />
      }
    >
      <View style={styles.photoBlock}>
        <PhotoPicker
          name={form.name}
          value={form.image_url}
          onChange={(url) => set('image_url', url)}
          onUploadingChange={setUploading}
        />
      </View>

      <SectionHeader title="Basics" style={styles.firstSection} />
      {field('name', 'Full name *', { autoCapitalize: 'words', placeholder: 'e.g. Rahul Sharma' })}
      {field('phone_number', 'Phone', { keyboardType: 'phone-pad', hint: own ? undefined : 'Used for WhatsApp fee reminders' })}
      <AppText variant="label" tone="secondary" style={styles.label}>
        Gender
      </AppText>
      <View style={styles.chips}>
        {GENDERS.map((g) => (
          <Chip key={g} label={g} selected={form.gender.toLowerCase() === g.toLowerCase()} onPress={() => set('gender', g.toLowerCase())} />
        ))}
      </View>
      <View style={styles.row}>
        <View style={styles.flex}>
          <DateField
            label="Date of birth"
            value={dobLocal}
            onChange={(v) => set('dob', v ? localDateToDob(v) : '')}
            placeholder="Not set"
            clearable
            hint={dobLegacy ? `Saved as "${dobLegacy}"` : undefined}
          />
        </View>
        <View style={styles.flex}>{field('height', 'Height (cm)', { keyboardType: 'decimal-pad', placeholder: 'e.g. 170' })}</View>
      </View>
      {field('profession', 'Profession')}

      <SectionHeader title="Training" />
      <AppText variant="label" tone="secondary" style={styles.label}>
        {own ? 'What you train (shown first when logging)' : 'What they train (shown first when logging)'}
      </AppText>
      <ActivityPicker value={form.activities} onChange={(v) => set('activities', v)} />
      {field('goals', 'Goals', { multiline: true, placeholder: 'e.g. Lose 5 kg, run a 10K' })}
      {own ? null : (
        <View style={styles.row}>
          <View style={styles.flex}>
            <DateField
              label="Start date"
              value={form.start_date}
              onChange={(v) => set('start_date', v)}
              placeholder="Not set"
              clearable
              error={errors.start_date}
            />
          </View>
          <View style={styles.flex}>{field('membership_type', 'Plan', { placeholder: 'e.g. Monthly' })}</View>
        </View>
      )}
      {field('active_supplements', 'Supplements')}
      {own ? null : (
        <Card style={styles.switchCard}>
          <SwitchRow label="Active client" value={form.active_status} onValueChange={(v) => set('active_status', v)} />
        </Card>
      )}

      <SectionHeader title="Private" />
      {field('emergency_contact', 'Emergency contact')}
      {own ? null : field('notes', 'Notes (only you see these)', { multiline: true })}

      {traineeId && !own ? (
        <Button title="Delete client" variant="dangerGhost" onPress={() => void onDelete()} disabled={saving} style={styles.delete} />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  row: { flexDirection: 'row', gap: Spacing.small },
  photoBlock: { alignItems: 'center', marginBottom: Spacing.small },
  firstSection: { marginTop: Spacing.small },
  label: { marginBottom: Spacing.small - 2 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: Spacing.small },
  switchCard: { paddingVertical: 0, marginBottom: Spacing.medium },
  delete: { marginTop: Spacing.large },
});
