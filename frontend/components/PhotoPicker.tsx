import React, { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import Toast from 'react-native-toast-message';

import { Radii, Spacing } from '@/constants/theme';
import { useTheme, useThemedStyles, type Theme } from '../app/contexts/ThemeContext';
import { errorMessage } from '../app/services/http';
import { uploadImage } from '../app/services/uploadService';
import { AppText } from './AppText';
import { Avatar } from './Avatar';
import { Button } from './Button';

type Props = {
  /** Name used for the initials while there is no photo. */
  name?: string;
  /** Current photo URL, or '' for none. */
  value: string;
  onChange: (url: string) => void;
  /** Reports uploads in progress so the screen can hold its Save button. */
  onUploadingChange?: (uploading: boolean) => void;
  size?: number;
};

/**
 * Round photo with a camera badge: tap to pick a square photo from the library, which is uploaded
 * and returned as a URL. Shows "Remove photo" once one is set. Used for clients and coaches alike.
 */
export function PhotoPicker({ name, value, onChange, onUploadingChange, size = 96 }: Props): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const [uploading, setUploading] = useState(false);

  const setBusy = (busy: boolean): void => {
    setUploading(busy);
    onUploadingChange?.(busy);
  };

  const pick = async (): Promise<void> => {
    let result: ImagePicker.ImagePickerResult;
    try {
      result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.7,
      });
    } catch (e: unknown) {
      console.warn('photo picker failed', e instanceof Error ? e.message : String(e));
      Toast.show({ type: 'error', text1: 'Could not open photos', text2: errorMessage(e) });
      return;
    }
    if (result.canceled || !result.assets[0]) return;
    const asset = result.assets[0];
    setBusy(true);
    try {
      onChange(await uploadImage({ uri: asset.uri, mimeType: asset.mimeType, fileName: asset.fileName ?? undefined }));
    } catch (e: unknown) {
      Toast.show({ type: 'error', text1: 'Photo not uploaded', text2: errorMessage(e) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.block}>
      <Pressable
        onPress={() => void pick()}
        disabled={uploading}
        style={styles.wrap}
        accessibilityRole="button"
        accessibilityLabel={value ? 'Change photo' : 'Add photo'}
      >
        <Avatar name={name || undefined} uri={value || undefined} size={size} />
        <View style={styles.camera}>
          {uploading ? (
            <ActivityIndicator size="small" color={colors.onAccent} />
          ) : (
            <Ionicons name="camera" size={16} color={colors.onAccent} />
          )}
        </View>
      </Pressable>
      {value ? (
        <Button title="Remove photo" variant="ghost" size="small" onPress={() => onChange('')} />
      ) : (
        <AppText variant="caption" tone="secondary" style={styles.hint}>
          Tap to add a photo
        </AppText>
      )}
    </View>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    block: { alignItems: 'center' },
    wrap: { alignSelf: 'center' },
    camera: {
      position: 'absolute',
      right: 0,
      bottom: 0,
      width: 32,
      height: 32,
      borderRadius: Radii.pill,
      backgroundColor: colors.accent,
      borderWidth: 3,
      borderColor: colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    hint: { marginTop: Spacing.small },
  });
