/**
 * Compares dotted version strings numerically ("1.10.0" > "1.9.2").
 * Returns -1, 0 or 1. Missing or non-numeric parts count as 0.
 */
export function compareVersions(a: string, b: string): number {
  const pa = a.split('.').map((p) => parseInt(p, 10) || 0);
  const pb = b.split('.').map((p) => parseInt(p, 10) || 0);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const x = pa[i] ?? 0;
    const y = pb[i] ?? 0;
    if (x !== y) {
      return x < y ? -1 : 1;
    }
  }
  return 0;
}

/** True when the installed version is older than the minimum the server supports. */
export function isUpdateRequired(installed: string, minSupported: string): boolean {
  return compareVersions(installed, minSupported) < 0;
}

/** Where this install stands against the store. */
export type StoreStatus =
  | { kind: 'unknown' }
  | { kind: 'current' }
  | { kind: 'available'; latest: string }
  | { kind: 'required'; minimum: string };

/** Compare this install with the server's versions. No answer from the server means "unknown". */
export function storeStatus(
  installed: string,
  cfg: { min_supported_version?: string; latest_version?: string } | null
): StoreStatus {
  if (!cfg) {
    return { kind: 'unknown' };
  }
  if (cfg.min_supported_version && isUpdateRequired(installed, cfg.min_supported_version)) {
    return { kind: 'required', minimum: cfg.min_supported_version };
  }
  if (cfg.latest_version && compareVersions(installed, cfg.latest_version) < 0) {
    return { kind: 'available', latest: cfg.latest_version };
  }
  return { kind: 'current' };
}

/** "Later" on the update bar hides it for this long, for that one version. */
export const SNOOZE_MS = 3 * 24 * 60 * 60 * 1000;

/** True while "Later" was pressed for this exact version less than SNOOZE_MS ago. */
export function isSnoozeActive(saved: string | null, version: string, now: number): boolean {
  if (!saved) {
    return false;
  }
  const [savedVersion, untilRaw] = saved.split('|');
  const until = Number(untilRaw);
  return savedVersion === version && Number.isFinite(until) && now < until;
}

/**
 * True when a downloaded patch must be installed now: the server marked everything older than
 * `criticalAfter` as critical, the phone runs code from before then, and the patch is newer.
 * Missing or unreadable times never force a restart.
 */
export function isCriticalPatch(
  criticalAfter: string | undefined,
  runningCreatedAt: Date | null,
  downloadedCreatedAt: Date | null
): boolean {
  if (!criticalAfter || !runningCreatedAt || !downloadedCreatedAt) {
    return false;
  }
  const cutoff = Date.parse(criticalAfter);
  if (!Number.isFinite(cutoff)) {
    return false;
  }
  return runningCreatedAt.getTime() < cutoff && downloadedCreatedAt.getTime() >= cutoff;
}
