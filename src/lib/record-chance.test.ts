import { describe, expect, it } from 'vitest';
import { initialState, loadState, recordChanceBeaten, recordChances, recordChanceText, templateRecordChanceList, templateRecordChances } from './logic';
import type { AppState, SetEntry, Workout } from './types';

const DAY = 86_400_000;
const T0 = new Date(2026, 10, 1, 17).getTime();
let n = 0;

function set(weight: string, reps: string, extra: Partial<SetEntry> = {}): SetEntry {
  return { id: `s${n++}`, weight, reps, rpe: '', done: true, ...extra };
}
function workout(day: number, exercises: [string, SetEntry[]][]): Workout {
  const at = T0 + day * DAY;
  return {
    id: `w${n++}`,
    name: 'Push',
    startedAt: at,
    finishedAt: at + 3_600_000,
    exercises: exercises.map(([exerciseId, sets]) => ({ id: `e${n++}`, exerciseId, sets })),
  };
}
function withHistory(history: Workout[], extra: Partial<AppState> = {}): AppState {
  return { ...initialState(), history: [...history].reverse(), ...extra };
}
const NOW = T0 + 30 * DAY;

describe('rekordchancer (#416)', () => {
  it('giver "1 rep mere" og en vægt der slår bedste 1RM med de sædvanlige reps', () => {
    const s = withHistory([workout(0, [['bench', [set('40', '10', { warmup: true }), set('80', '5'), set('80', '5')]]])]);
    const c = recordChances(s, 'bench', 'kg', NOW);
    expect(c).toEqual([
      { kind: 'reps', weight: 80, reps: 6, e1rm: 96 },
      { kind: '1rm', weight: 82.5, reps: 5, e1rm: 96.3 },
    ]);
    expect(c.map((x) => recordChanceText(x, false))).toEqual(['1 rep mere på 80 kg', '82,5 kg × 5 slår din bedste 1RM']);
  });

  it('viser aldrig mere end +5 % over bedste 1RM', () => {
    // 100 × 1: én rep mere (100 × 2 ≈ 106,7) er over +5 %, men 102,5 × 1 er med
    const s = withHistory([workout(0, [['bench', [set('100', '1')]]])]);
    expect(recordChances(s, 'bench', 'kg', NOW)).toEqual([{ kind: '1rm', weight: 102.5, reps: 1, e1rm: 102.5 }]);
  });

  it('giver ingen chancer uden historik eller for tidsøvelser', () => {
    expect(recordChances(initialState(), 'bench', 'kg', NOW)).toEqual([]);
    const s = withHistory([workout(0, [['plank', [{ ...set('', ''), seconds: '60' }]]])]);
    expect(recordChances(s, 'plank', 'kg', NOW)).toEqual([]);
  });

  it('bruger kun de seneste 3 træninger til vægte og sædvanlige reps', () => {
    const s = withHistory([
      workout(0, [['bench', [set('90', '3')]]]), // gammel, tung – tæller kun som rekord
      workout(2, [['bench', [set('70', '8')]]]),
      workout(4, [['bench', [set('70', '8')]]]),
      workout(6, [['bench', [set('70', '8')]]]),
    ]);
    const c = recordChances(s, 'bench', 'kg', NOW);
    expect(c.map((x) => [x.kind, x.weight, x.reps])).toEqual([
      ['reps', 70, 9],
      ['1rm', 80, 8],
    ]);
    expect(c.every((x) => x.e1rm <= 99 * 1.05)).toBe(true);
  });

  it('virker for kropsvægtsøvelser med kropsvægten', () => {
    const s = withHistory([workout(0, [['pullup', [set('', '8'), set('', '8')]]])], { bodyWeight: 80 });
    const c = recordChances(s, 'pullup', 'kg', NOW);
    expect(c.map((x) => recordChanceText(x, true))).toEqual(['1 rep mere end din bedste (9 reps)', 'KV +2,5 × 8 slår din bedste 1RM']);
  });

  it('tæller øvelser med rekordchancer i en skabelon', () => {
    const s = withHistory([workout(0, [['bench', [set('80', '5')]], ['ohp', [set('40', '8')]], ['plank', [{ ...set('', ''), seconds: '60' }]]])]);
    const t = { id: 't1', name: 'Push', exercises: ['bench', 'ohp', 'plank', 'squat'].map((exerciseId) => ({ exerciseId, sets: 3 })) };
    const st = { ...s, templates: [t] };
    expect(templateRecordChances(st, 't1', 'kg', NOW)).toBe(2);
    expect(templateRecordChances(st, 'ukendt', 'kg', NOW)).toBe(0);
    // Listen til arket (#418): i skabelonens rækkefølge, kun øvelser med en chance
    const list = templateRecordChanceList(st, 't1', 'kg', NOW);
    expect(list.map((x) => x.exerciseId)).toEqual(['bench', 'ohp']);
    expect(recordChanceText(list[0].chance, false)).toBe('1 rep mere på 80 kg');
    expect(templateRecordChanceList(st, 'ukendt', 'kg', NOW)).toEqual([]);
  });

  it('ændrer ikke datamodellen – gamle data indlæses som før', () => {
    const s = withHistory([workout(0, [['bench', [set('80', '5')]]])]);
    const again = loadState(JSON.stringify(s));
    expect(recordChances(again, 'bench', 'kg', NOW)).toEqual(recordChances(s, 'bench', 'kg', NOW));
  });

  it('ser en rekordchance som slået, når et afkrydset arbejdssæt når den (#417)', () => {
    const c = { kind: 'reps' as const, weight: 80, reps: 6, e1rm: 96 };
    const we = (sets: SetEntry[]) => ({ id: 'x', exerciseId: 'bench', sets });
    expect(recordChanceBeaten(we([set('80', '5')]), c)).toBe(false);
    expect(recordChanceBeaten(we([set('80', '6', { done: false })]), c)).toBe(false);
    expect(recordChanceBeaten(we([set('80', '6', { warmup: true })]), c)).toBe(false);
    expect(recordChanceBeaten(we([set('80', '6')]), c)).toBe(true);
    expect(recordChanceBeaten(we([set('82.5', '7')]), c)).toBe(true);
  });
});
