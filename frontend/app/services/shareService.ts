import type { RefObject } from 'react';
import { Platform, Share, type View } from 'react-native';
import * as Sharing from 'expo-sharing';
import { captureRef } from 'react-native-view-shot';

/** 'copied': there was no share sheet (desktop browser), so the text is on the clipboard. */
export type ShareOutcome = 'shared' | 'dismissed' | 'copied';

async function shareTextOnWeb(message: string): Promise<ShareOutcome> {
  if (navigator.share) {
    try {
      await navigator.share({ text: message });
      return 'shared';
    } catch (e: unknown) {
      if (e instanceof Error && e.name === 'AbortError') return 'dismissed';
      // Some browsers have the function but refuse to open it: copy instead.
    }
  }
  await navigator.clipboard.writeText(message);
  return 'copied';
}

/** Opens the share sheet with a text. */
export async function shareText(message: string): Promise<ShareOutcome> {
  if (Platform.OS === 'web') return shareTextOnWeb(message);
  const result = await Share.share({ message });
  return result.action === Share.dismissedAction ? 'dismissed' : 'shared';
}

/** Shares a picture of a view. Where pictures cannot be shared (web), shares `fallback` as text. */
export async function shareView(view: RefObject<View | null>, title: string, fallback: string): Promise<ShareOutcome> {
  if (Platform.OS === 'web' || !(await Sharing.isAvailableAsync())) return shareText(fallback);
  const uri = await captureRef(view, { format: 'png', quality: 1, result: 'tmpfile' });
  await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: title });
  return 'shared';
}
