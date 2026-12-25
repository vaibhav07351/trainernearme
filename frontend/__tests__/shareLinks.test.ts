import { trainsSolo } from '../app/utils/account';
import { inviteCodeFromReferrer, storeLink } from '../app/utils/shareLinks';

const PLAY = 'https://play.google.com/store/apps/details?id=com.example.app';

/** What Play hands to the app after an install from `link`. */
const referrerOf = (link: string): string => new URL(link).searchParams.get('referrer') ?? '';

describe('store links', () => {
  it('carries the source, and the code only when there is one', () => {
    expect(referrerOf(storeLink(PLAY, 'friend'))).toBe('utm_source=friend');
    expect(referrerOf(storeLink(PLAY, 'coach_invite', 'R3S835'))).toBe('utm_source=coach_invite&invite_code=R3S835');
    expect(new URL(storeLink(PLAY, 'friend')).searchParams.get('id')).toBe('com.example.app');
  });

  it('gives the invited client the same code back', () => {
    expect(inviteCodeFromReferrer(referrerOf(storeLink(PLAY, 'coach_invite', 'R3S835')))).toBe('R3S835');
    expect(inviteCodeFromReferrer('utm_source%3Dcoach_invite%26invite_code%3DR3S835')).toBe('R3S835');
    expect(inviteCodeFromReferrer('invite_code=r3s835')).toBe('R3S835');
  });

  it.each([
    null,
    '',
    'utm_source=google-play&utm_medium=organic',
    'invite_code=',
    'invite_code=R3S83',
    'invite_code=R3S8355',
    'invite_code=R3S83O',
    'my_invite_code=R3S835',
    'invite_code=<b>x</b>',
    '%E0%A4%A',
  ])('ignores %p', (referrer) => {
    expect(inviteCodeFromReferrer(referrer)).toBeNull();
  });
});

describe('trainsSolo', () => {
  it('is a client with a record and no coach', () => {
    expect(trainsSolo({ role: 'client', trainee_id: 't1' })).toBe(true);
    expect(trainsSolo({ role: 'client', trainee_id: 't1', trainer_id: 'c1' })).toBe(false);
    expect(trainsSolo({ role: 'client' })).toBe(false);
    expect(trainsSolo({ role: 'trainer', trainer_id: 'c1' })).toBe(false);
    expect(trainsSolo(null)).toBe(false);
  });
});
