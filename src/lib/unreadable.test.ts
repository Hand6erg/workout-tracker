import { describe, expect, it } from 'vitest';
import { initialState, isUnreadableState, loadState, STORAGE_KEY, UNREADABLE_PREFIX, unreadableKey, unreadableKeys, unreadableText } from './logic';

describe('ulæselige gemte data (#616)', () => {
  it('intet gemt er en ny start, ikke ulæseligt', () => {
    expect(isUnreadableState(null)).toBe(false);
    expect(isUnreadableState('')).toBe(false);
  });

  it('gyldige data kan læses', () => {
    expect(isUnreadableState(JSON.stringify(initialState()))).toBe(false);
  });

  it('ødelagt JSON og data fra en nyere version er ulæselige, men loadState giver stadig en tom start', () => {
    const corrupt = JSON.stringify(initialState()).slice(0, 40);
    const future = JSON.stringify({ ...initialState(), version: 2 });
    for (const raw of [corrupt, future, 'null', '42']) {
      expect(isUnreadableState(raw)).toBe(true);
      expect(loadState(raw).history).toEqual([]);
    }
  });

  it('kopien gemmes under sin egen nøgle, og kun gyldige kopi-nøgler findes, ældste først', () => {
    expect(unreadableKey(1000)).toBe(`${STORAGE_KEY}-unreadable-1000`);
    expect(unreadableKey(1000).startsWith(UNREADABLE_PREFIX)).toBe(true);
    const keys = [STORAGE_KEY, unreadableKey(300), 'andet', unreadableKey(20), `${UNREADABLE_PREFIX}x`];
    expect(unreadableKeys(keys)).toEqual([unreadableKey(20), unreadableKey(300)]);
  });

  it('forklaringen skelner mellem en nyere version og ødelagte data', () => {
    expect(unreadableText(JSON.stringify({ version: 2 }))).toMatch(/nyere version/);
    expect(unreadableText('{"version":1,"hist')).toBe('Dine gemte data kunne ikke læses.');
  });
});
