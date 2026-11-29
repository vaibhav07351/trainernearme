import { showsAsSlipping } from '../app/utils/lastLogged';

describe('showsAsSlipping', () => {
  it('flags an at-risk client who has logged before', () => {
    expect(showsAsSlipping({ at_risk: true, last_activity_date: '2026-11-20' })).toBe(true);
  });

  it('does not flag a client who has never logged', () => {
    expect(showsAsSlipping({ at_risk: true })).toBe(false);
    expect(showsAsSlipping({ at_risk: true, last_activity_date: '' })).toBe(false);
  });

  it('does not flag a client who is on track', () => {
    expect(showsAsSlipping({ at_risk: false, last_activity_date: '2026-11-28' })).toBe(false);
  });
});
