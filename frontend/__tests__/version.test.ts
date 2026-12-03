import { compareVersions, isCriticalPatch, isSnoozeActive, isUpdateRequired, SNOOZE_MS, storeStatus } from '../app/utils/version';

describe('version compare', () => {
  it('compares numerically, not as text', () => {
    expect(compareVersions('1.10.0', '1.9.2')).toBe(1);
    expect(compareVersions('1.1.0', '1.1.0')).toBe(0);
    expect(compareVersions('1.0.9', '1.1.0')).toBe(-1);
    expect(compareVersions('2', '1.9.9')).toBe(1);
    expect(compareVersions('1.1', '1.1.0')).toBe(0);
  });

  it('flags only builds older than the minimum', () => {
    expect(isUpdateRequired('1.0.0', '1.1.0')).toBe(true);
    expect(isUpdateRequired('1.1.0', '1.1.0')).toBe(false);
    expect(isUpdateRequired('1.2.0', '1.1.0')).toBe(false);
  });
});

describe('store status', () => {
  it('blocks below the minimum, before looking at the latest version', () => {
    expect(storeStatus('1.0.0', { min_supported_version: '1.1.0', latest_version: '1.2.0' })).toEqual({
      kind: 'required',
      minimum: '1.1.0',
    });
  });

  it('offers the latest version when this one still works', () => {
    expect(storeStatus('1.1.0', { min_supported_version: '1.0.0', latest_version: '1.2.0' })).toEqual({
      kind: 'available',
      latest: '1.2.0',
    });
  });

  it('is current at the latest version, and unknown when the server could not be reached', () => {
    expect(storeStatus('1.2.0', { min_supported_version: '1.0.0', latest_version: '1.2.0' })).toEqual({ kind: 'current' });
    expect(storeStatus('1.1.0', null)).toEqual({ kind: 'unknown' });
  });
});

describe('Later on the update bar', () => {
  const now = 1_000_000;

  it('hides that version until the snooze runs out', () => {
    expect(isSnoozeActive(`1.2.0|${now + SNOOZE_MS}`, '1.2.0', now)).toBe(true);
    expect(isSnoozeActive(`1.2.0|${now}`, '1.2.0', now)).toBe(false);
  });

  it('shows a newer version straight away and ignores damaged values', () => {
    expect(isSnoozeActive(`1.2.0|${now + SNOOZE_MS}`, '1.3.0', now)).toBe(false);
    expect(isSnoozeActive(null, '1.2.0', now)).toBe(false);
    expect(isSnoozeActive('1.2.0|soon', '1.2.0', now)).toBe(false);
  });
});

describe('critical patch', () => {
  const cutoff = '2026-12-03T10:00:00Z';
  const before = new Date('2026-12-01T08:00:00Z');
  const after = new Date('2026-12-03T10:05:00Z');

  it('installs now when old code meets a patch made after the cutoff', () => {
    expect(isCriticalPatch(cutoff, before, after)).toBe(true);
  });

  it('waits when the phone already runs newer code or the patch is older', () => {
    expect(isCriticalPatch(cutoff, after, new Date('2026-12-04T09:00:00Z'))).toBe(false);
    expect(isCriticalPatch(cutoff, before, new Date('2026-12-02T09:00:00Z'))).toBe(false);
  });

  it('never forces a restart on a missing or unreadable time', () => {
    expect(isCriticalPatch(undefined, before, after)).toBe(false);
    expect(isCriticalPatch('', before, after)).toBe(false);
    expect(isCriticalPatch('soon', before, after)).toBe(false);
    expect(isCriticalPatch(cutoff, null, after)).toBe(false);
  });
});
