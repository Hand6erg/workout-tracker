import { describe, expect, it } from 'vitest';
import { activityStartFromDate, parseActivityMinutes } from './logic';

describe('"Anden aktivitet" på startskærmen (#805)', () => {
  const now = new Date(2026, 11, 9, 18, 30).getTime();

  it('i dag bruger tidspunktet nu, en anden dag lander kl. 12 den dag', () => {
    expect(activityStartFromDate('2026-12-09', now)).toBe(now);
    expect(activityStartFromDate('2026-12-07', now)).toBe(new Date(2026, 11, 7, 12).getTime());
    expect(activityStartFromDate('2026-02-31', now)).toBeNull();
    expect(activityStartFromDate('', now)).toBeNull();
  });

  it('minutter skal være 1–1440 hele minutter', () => {
    expect(parseActivityMinutes('30')).toBe(30);
    expect(parseActivityMinutes(' 45,4 ')).toBe(45);
    expect(parseActivityMinutes('')).toBeNull();
    expect(parseActivityMinutes('0')).toBeNull();
    expect(parseActivityMinutes('abc')).toBeNull();
    expect(parseActivityMinutes('2000')).toBeNull();
  });
});
