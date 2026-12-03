import * as Updates from 'expo-updates';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState, Platform } from 'react-native';
import Toast from 'react-native-toast-message';

import { config } from '../config';
import { currentRouteName, subscribeRoute } from '../services/currentRoute';
import {
  checkAndDownloadPatch,
  isStoreUpdateSnoozed,
  loadVersionConfig,
  patchesSupported,
  restartIntoPatch,
  runningCodeCreatedAt,
  snoozeStoreUpdate,
} from '../services/updateService';
import type { AppVersionConfig } from '../types/auth';
import { isCriticalPatch, storeStatus, type StoreStatus } from '../utils/version';

/** A patch is looked for again on return to the app at most this often (launch checks too). */
const PATCH_RECHECK_MS = 30 * 60 * 1000;
/** How long "Installing an important fix" shows before the app restarts. */
const CRITICAL_RESTART_DELAY_MS = 3_000;
/** Screens where someone is typing: a critical restart waits until they leave. */
const FORM_SCREENS = new Set([
  'TrainerExpertise',
  'ClientInterests',
  'TraineeForm',
  'AddPackage',
  'AddPayment',
  'UpiSettings',
  'WorkoutLogForm',
  'AddCustomCategory',
  'AddCustomExercise',
  'AddExerciseForm',
  'LogSession',
  'Exercise',
  'BodyMetric',
  'AddFood',
]);

/** What the top-of-app update bar should say, most urgent first; null shows nothing. */
export type UpdateNotice =
  | { kind: 'critical-installing' }
  | { kind: 'critical-waiting' }
  | { kind: 'patch-ready' }
  | { kind: 'store-available'; latest: string }
  | null;

/** Result of "Check for updates" on the Account screen. */
export type CheckOutcome =
  | { kind: 'restarting' }
  | { kind: 'store'; latest: string }
  | { kind: 'current' }
  | { kind: 'offline' };

type AppUpdates = {
  store: StoreStatus;
  notice: UpdateNotice;
  checkNow: () => Promise<CheckOutcome>;
  restartNow: () => Promise<void>;
  dismissNotice: () => Promise<void>;
};

const AppUpdatesContext = createContext<AppUpdates | null>(null);

type LoadedStore = { config: AppVersionConfig; snoozed: boolean };

/** The server's version config plus whether "Later" hides its newer version; null when offline. */
async function loadStore(): Promise<LoadedStore | null> {
  const loaded = await loadVersionConfig();
  if (!loaded) {
    return null;
  }
  const status = storeStatus(config.appVersion, loaded);
  return { config: loaded, snoozed: status.kind === 'available' && (await isStoreUpdateSnoozed(status.latest)) };
}

/**
 * Keeps the app's update state: the store version check (start and every return to the app),
 * patches downloaded in the background, critical patches, and "Check for updates".
 * Offline never blocks anyone: a failed check just means "nothing to say".
 */
export function AppUpdatesProvider({ children }: { children: ReactNode }): React.JSX.Element {
  const updates = Updates.useUpdates();
  const [versionConfig, setVersionConfig] = useState<AppVersionConfig | null>(null);
  const [storeSnoozed, setStoreSnoozed] = useState(false);
  const [patchDismissed, setPatchDismissed] = useState(false);
  const [routeName, setRouteName] = useState(currentRouteName());
  const lastPatchCheck = useRef(0);

  useEffect(() => subscribeRoute(setRouteName), []);

  const applyStore = useCallback((loaded: LoadedStore | null): void => {
    if (loaded) {
      setVersionConfig(loaded.config);
      setStoreSnoozed(loaded.snoozed);
    }
  }, []);

  // Start, and every return to the app: versions every time (one small request), patches at
  // most every 30 minutes.
  useEffect(() => {
    lastPatchCheck.current = Date.now();
    void loadStore().then(applyStore);
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') {
        return;
      }
      void loadStore().then(applyStore);
      if (patchesSupported() && Date.now() - lastPatchCheck.current >= PATCH_RECHECK_MS) {
        lastPatchCheck.current = Date.now();
        checkAndDownloadPatch().catch(() => {
          // Already logged by updateService; the next return to the app tries again.
        });
      }
    });
    return () => sub.remove();
  }, [applyStore]);

  const store = useMemo(() => storeStatus(config.appVersion, versionConfig), [versionConfig]);
  const patchReady = patchesSupported() && updates.isUpdatePending;
  const critical =
    patchReady &&
    isCriticalPatch(versionConfig?.critical_update_after, runningCodeCreatedAt(), updates.downloadedUpdate?.createdAt ?? null);
  const typing = routeName !== undefined && FORM_SCREENS.has(routeName);

  // A critical patch installs by itself, but never while someone is filling in a form.
  useEffect(() => {
    if (!critical || typing) {
      return undefined;
    }
    const timer = setTimeout(() => {
      restartIntoPatch().catch(() => {
        // Logged by updateService; the patch still installs on the next launch.
      });
    }, CRITICAL_RESTART_DELAY_MS);
    return () => clearTimeout(timer);
  }, [critical, typing]);

  const notice = useMemo<UpdateNotice>(() => {
    if (critical) {
      return { kind: typing ? 'critical-waiting' : 'critical-installing' };
    }
    if (patchReady && !patchDismissed) {
      return { kind: 'patch-ready' };
    }
    if (Platform.OS !== 'web' && store.kind === 'available' && !storeSnoozed) {
      return { kind: 'store-available', latest: store.latest };
    }
    return null;
  }, [critical, typing, patchReady, patchDismissed, store, storeSnoozed]);

  const dismissNotice = useCallback(async (): Promise<void> => {
    if (notice?.kind === 'patch-ready') {
      // Still installed at the next launch; just stop showing the bar this session.
      setPatchDismissed(true);
    } else if (notice?.kind === 'store-available') {
      setStoreSnoozed(true);
      await snoozeStoreUpdate(notice.latest);
    }
  }, [notice]);

  const checkNow = useCallback(async (): Promise<CheckOutcome> => {
    if (Platform.OS === 'web') {
      // The website always serves the newest build; a reload picks it up.
      await restartIntoPatch();
      return { kind: 'restarting' };
    }
    let patchFailed = false;
    try {
      lastPatchCheck.current = Date.now();
      if ((await checkAndDownloadPatch()) === 'downloaded' || patchReady) {
        Toast.show({ type: 'info', text1: 'Installing the latest fix', text2: 'TrainerNearMe restarts in a moment.' });
        await restartIntoPatch();
        return { kind: 'restarting' };
      }
    } catch {
      // Logged by updateService; reported to the person as "could not check" below.
      patchFailed = true;
    }
    const loaded = await loadStore();
    applyStore(loaded);
    const latest = storeStatus(config.appVersion, loaded?.config ?? null);
    if (latest.kind === 'required') {
      return { kind: 'store', latest: latest.minimum };
    }
    if (latest.kind === 'available') {
      return { kind: 'store', latest: latest.latest };
    }
    if (latest.kind === 'unknown' || patchFailed) {
      return { kind: 'offline' };
    }
    return { kind: 'current' };
  }, [patchReady, applyStore]);

  const value = useMemo<AppUpdates>(
    () => ({ store, notice, checkNow, restartNow: restartIntoPatch, dismissNotice }),
    [store, notice, checkNow, dismissNotice]
  );
  return <AppUpdatesContext.Provider value={value}>{children}</AppUpdatesContext.Provider>;
}

export function useAppUpdates(): AppUpdates {
  const value = useContext(AppUpdatesContext);
  if (!value) {
    throw new Error('useAppUpdates must be used inside AppUpdatesProvider');
  }
  return value;
}
