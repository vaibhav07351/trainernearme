/**
 * Play Store links the app shares. Google Play hands the `referrer` part to the app after an
 * install, so a coach's invite code is filled in for the client, and the Play Console shows which
 * kind of share brought each install.
 */

export const INVITE_CODE_LENGTH = 6;
/** The server's alphabet: no I, O, 0 or 1. */
const INVITE_CODE = /^[A-HJ-NP-Z2-9]{6}$/;

export type ShareSource = 'coach_invite' | 'workout_card' | 'friend';

export function storeLink(playStoreUrl: string, source: ShareSource, inviteCode?: string): string {
  const referrer = `utm_source=${source}${inviteCode ? `&invite_code=${inviteCode}` : ''}`;
  return `${playStoreUrl}&referrer=${encodeURIComponent(referrer)}`;
}

/**
 * The invite code in a Play install referrer, or null. The referrer is outside input (anyone can
 * build such a link), so only a well-formed code is accepted; the user still has to tap Join.
 */
export function inviteCodeFromReferrer(referrer: string | null | undefined): string | null {
  if (!referrer) return null;
  let text = referrer;
  try {
    text = decodeURIComponent(referrer);
  } catch {
    // Not percent-encoded: use it as it is.
  }
  const code = /(?:^|&)invite_code=([^&]*)/.exec(text)?.[1]?.toUpperCase() ?? '';
  return INVITE_CODE.test(code) ? code : null;
}
