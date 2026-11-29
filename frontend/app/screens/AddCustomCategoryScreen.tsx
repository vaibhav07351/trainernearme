import React, { useLayoutEffect, useState } from 'react';
import { StyleSheet } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import { Spacing } from '@/constants/theme';
import { errorMessage } from '../services/http';
import { addCategory, deleteCategory, renameCategory } from '../services/workoutService';
import type { RootStackParamList } from '../types/navigation';
import { confirmAction } from '../utils/confirm';

type Props = NativeStackScreenProps<RootStackParamList, 'AddCustomCategory'>;

/** Add a workout category, or edit one (rename or delete). */
export default function AddCustomCategoryScreen({ route, navigation }: Props): React.JSX.Element {
  const { traineeId, categoryId, currentName } = route.params;
  const [name, setName] = useState(currentName ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useLayoutEffect(() => {
    navigation.setOptions({ title: categoryId ? 'Edit category' : 'New category' });
  }, [navigation, categoryId]);

  const onSave = async (): Promise<void> => {
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Enter a name');
      return;
    }
    setSaving(true);
    try {
      if (categoryId) await renameCategory(categoryId, traineeId, trimmed);
      else await addCategory(traineeId, trimmed);
      navigation.goBack();
    } catch (e: unknown) {
      setError(errorMessage(e));
      setSaving(false);
    }
  };

  const onDelete = async (): Promise<void> => {
    if (!categoryId) return;
    const ok = await confirmAction({
      title: `Delete ${currentName ?? 'this category'}?`,
      message: 'Its exercises are removed from the list. Past logs stay.',
      confirmLabel: 'Delete',
      destructive: true,
    });
    if (!ok) return;
    setSaving(true);
    try {
      await deleteCategory(categoryId, traineeId);
      navigation.goBack();
    } catch (e: unknown) {
      setError(errorMessage(e));
      setSaving(false);
    }
  };

  return (
    <Screen footer={<Button title="Save" onPress={() => void onSave()} loading={saving} />}>
      <TextField label="Category name" value={name} onChangeText={setName} maxLength={60} autoFocus={!categoryId} />
      {error ? <AppText tone="error">{error}</AppText> : null}
      {categoryId ? (
        <Button title="Delete category" variant="dangerGhost" icon="trash-outline" onPress={() => void onDelete()} disabled={saving} style={styles.delete} />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  delete: { marginTop: Spacing.large },
});
