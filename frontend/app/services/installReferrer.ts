import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Application from 'expo-application';

import { inviteCodeFromReferrer } from '../utils/shareLinks';
import { withTimeout } from '../utils/withTimeout';

/** Play keeps reporting the same referrer for 90 days, so a code is offered until it is tried once. */
const USED_KEY = 'trainernearme.install_code_used';
const REFERRER_TIMEOUT_MS = 4000;

/** The coach's invite code this app was installed with, or null. Never throws: it is a shortcut. */
export async function getInstallInviteCode(): Promise<string | null> {
  if (Platform.OS !== 'android') return null;
  try {
    const code = inviteCodeFromReferrer(await withTimeout(Application.getInstallReferrerAsync(), REFERRER_TIMEOUT_MS));
    return code && code !== (await AsyncStorage.getItem(USED_KEY)) ? code : null;
  } catch (e: unknown) {
    console.warn('install referrer not read', e instanceof Error ? e.message : String(e));
    return null;
  }
}

/** Stops offering a code once it was used (it works once). */
export async function markInstallCodeUsed(code: string): Promise<void> {
  try {
    await AsyncStorage.setItem(USED_KEY, code);
  } catch (e: unknown) {
    console.warn('install code not marked used', e instanceof Error ? e.message : String(e));
  }
}
