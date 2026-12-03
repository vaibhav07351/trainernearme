import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Updates from 'expo-updates';
import { Platform } from 'react-native';

import type { AppVersionConfig } from '../types/auth';
import { isSnoozeActive, SNOOZE_MS } from '../utils/version';
import { fetchAppVersionConfig } from './accountService';

/**
 * App updates: the server's version config (store versions, critical patches) and patch
 * updates (EAS Update), which reach installed apps without a store release. Launch already
 * downloads patches in the background; this lets the app check again, restart into one, and
 * label the running code.
 */

/** Result of asking the update server for a newer patch. */
export type PatchCheck = 'downloaded' | 'none' | 'unsupported';

const PATCH_CHECK_TIMEOUT_MS = 20_000;
const SNOOZE_KEY = 'ironcoach.update_snooze';

/** Patches only exist in store/preview builds; never on web, in Expo Go or in development. */
export function patchesSupported(): boolean {
  return Platform.OS !== 'web' && Updates.isEnabled && !__DEV__;
}

/** The server's version config, or null when it cannot be reached (never blocks anyone). */
export async function loadVersionConfig(): Promise<AppVersionConfig | null> {
  try {
    return await fetchAppVersionConfig();
  } catch (e) {
    console.warn('version config not loaded', e instanceof Error ? e.message : String(e));
    return null;
  }
}

function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`patch check timed out after ${ms}ms`)), ms);
    work.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error instanceof Error ? error : new Error(String(error)));
      }
    );
  });
}

/**
 * Check for a newer patch and download it. Throws when the update server cannot be reached, so
 * the caller can tell "up to date" apart from "could not check".
 */
export async function checkAndDownloadPatch(): Promise<PatchCheck> {
  if (!patchesSupported()) {
    return 'unsupported';
  }
  const work = (async (): Promise<PatchCheck> => {
    const check = await Updates.checkForUpdateAsync();
    if (!check.isAvailable) {
      return 'none';
    }
    const fetched = await Updates.fetchUpdateAsync();
    return fetched.isNew || fetched.isRollBackToEmbedded ? 'downloaded' : 'none';
  })();
  try {
    return await withTimeout(work, PATCH_CHECK_TIMEOUT_MS);
  } catch (e) {
    console.warn('patch check failed', e instanceof Error ? e.message : String(e));
    throw e;
  }
}

/** Restart into the downloaded patch (on web: reload the page, which serves the newest build). */
export async function restartIntoPatch(): Promise<void> {
  if (Platform.OS === 'web') {
    (globalThis as { location?: { reload: () => void } }).location?.reload();
    return;
  }
  try {
    await Updates.reloadAsync();
  } catch (e) {
    console.warn('restart into patch failed', e instanceof Error ? e.message : String(e));
    throw e;
  }
}

/** When the running code was made: the patch time, or the store build's time. */
export function runningCodeCreatedAt(): Date | null {
  return Updates.createdAt;
}

/** Short label for Account: "patch 1a2b3c4d", or "" for the code that came with the build. */
export function runningPatchLabel(): string {
  if (!patchesSupported() || Updates.isEmbeddedLaunch || !Updates.updateId) {
    return '';
  }
  return `patch ${Updates.updateId.slice(0, 8)}`;
}

export async function isStoreUpdateSnoozed(version: string): Promise<boolean> {
  try {
    return isSnoozeActive(await AsyncStorage.getItem(SNOOZE_KEY), version, Date.now());
  } catch (e) {
    console.warn('update snooze not read', e instanceof Error ? e.message : String(e));
    return false;
  }
}

export async function snoozeStoreUpdate(version: string): Promise<void> {
  await AsyncStorage.setItem(SNOOZE_KEY, `${version}|${Date.now() + SNOOZE_MS}`);
}
