import { describe, expect, it } from 'vitest';
import {
  initialState,
  loadState,
  mergeStates,
  percentTable,
  usesPlates,
  warmupSetsByStep,
  warmupSetsFor,
  progressionHint,
  reducer,
  roundToStep,
  trackedReducer,
  weightStep,
  weightStepInfo,
  bumpWeightValue,
  weightStepLb,
} from './logic';
import type { AppState } from './types';

const T0 = Date.UTC(2026, 0, 5, 10);

function logged(exerciseId: string, sets: [string, string][], base: AppState = initialState()): AppState {
  let s = reducer(base, { type: 'START_WORKOUT', now: T0 });
  s = reducer(s, { type: 'ADD_EXERCISES', exerciseIds: [exerciseId] });
  const weId = s.active!.exercises[0].id;
  sets.forEach(([weight, reps], i) => {
    if (i > 0) s = reducer(s, { type: 'ADD_SET', weId });
    const set = s.active!.exercises[0].sets[i];
    s = reducer(s, { type: 'UPDATE_SET', weId, setId: set.id, patch: { weight, reps } });
    s = reducer(s, { type: 'TOGGLE_SET', weId, setId: set.id, now: T0 });
  });
  return reducer(s, { type: 'FINISH_WORKOUT', now: T0 });
}

describe('vægtspring pr. øvelse (#437)', () => {
  it('forslag ud fra udstyret: håndvægt 2 kg, stang 2,5 kg, maskine 5 kg', () => {
    const s = initialState();
    expect(weightStepInfo(s, 'curl')).toEqual({ step: 2, source: 'suggested' });
    expect(weightStepInfo(s, 'bench')).toEqual({ step: 2.5, source: 'suggested' });
    expect(weightStepInfo(s, 'leg-press')).toEqual({ step: 5, source: 'suggested' });
  });

  it('eget spring overskriver forslaget, og undefined går tilbage til forslaget', () => {
    let s = reducer(initialState(), { type: 'SET_WEIGHT_STEP', exerciseId: 'curl', step: 2.5 });
    expect(weightStepInfo(s, 'curl')).toEqual({ step: 2.5, source: 'own' });
    s = reducer(s, { type: 'SET_WEIGHT_STEP', exerciseId: 'curl' });
    expect(weightStepInfo(s, 'curl')).toEqual({ step: 2, source: 'suggested' });
    expect(s.exercises.find((e) => e.id === 'curl')).not.toHaveProperty('weightStep');
  });

  it('ugyldige spring (0, -1, 99, NaN) gemmes ikke; ukendt øvelse ændrer intet', () => {
    const s = initialState();
    for (const step of [0, -1, 99, NaN]) {
      expect(reducer(s, { type: 'SET_WEIGHT_STEP', exerciseId: 'curl', step })).toBe(s);
    }
    expect(reducer(s, { type: 'SET_WEIGHT_STEP', exerciseId: 'ukendt', step: 2 })).toBe(s);
    expect(weightStep(reducer(s, { type: 'SET_WEIGHT_STEP', exerciseId: 'curl', step: 0.25 }), 'curl')).toBe(0.25);
    expect(weightStep(reducer(s, { type: 'SET_WEIGHT_STEP', exerciseId: 'curl', step: 20 }), 'curl')).toBe(20);
  });

  it('roundToStep runder til nærmeste multiplum uden flydende-komma-støj', () => {
    expect(roundToStep(63, 2.5)).toBe(62.5);
    expect(roundToStep(23, 2)).toBe(24);
    expect(roundToStep(62.49999, 2.5)).toBe(62.5);
    expect(roundToStep(0.7, 0.25)).toBe(0.75);
    expect(roundToStep(41, 5)).toBe(40);
    expect(roundToStep(-10, 2.5)).toBe(0);
    expect(roundToStep(1, 5)).toBe(0);
  });

  it('progression på maskine: 50 kg × 10 → 55 kg; med eget spring 7 kg → 57 kg', () => {
    const s = logged('leg-press', [['50', '10'], ['50', '10']]);
    expect(progressionHint(s, 'leg-press')!.next).toEqual({ weight: 55, reps: 10 });
    const own = reducer(s, { type: 'SET_WEIGHT_STEP', exerciseId: 'leg-press', step: 7 });
    expect(progressionHint(own, 'leg-press')!.next).toEqual({ weight: 57, reps: 10 });
  });

  it('let RPE giver stadig to spring, og dobbelt progression bruger springet', () => {
    let s = logged('leg-press', [['50', '12']]);
    const set = s.history[0].exercises[0].sets[0];
    s = { ...s, history: [{ ...s.history[0], exercises: [{ ...s.history[0].exercises[0], sets: [{ ...set, rpe: '6' }] }] }] };
    expect(progressionHint(s, 'leg-press')!.next.weight).toBe(60);
    const plain = logged('leg-press', [['50', '12']]);
    expect(progressionHint(plain, 'leg-press', { repMin: 8, repMax: 12 })!.next).toEqual({ weight: 55, reps: 8 });
  });

  it('gamle data uden weightStep indlæses og får forslagene', () => {
    const old = initialState() as Partial<AppState>;
    const s = loadState(JSON.stringify(old))!;
    expect(s.exercises.some((e) => 'weightStep' in e)).toBe(false);
    expect(weightStep(s, 'curl')).toBe(2);
    expect(weightStep(s, 'squat')).toBe(2.5);
  });

  it('springet gemmes i backup og flettes mellem enheder som pausetiden', () => {
    const phone = trackedReducer(initialState(), { type: 'SET_WEIGHT_STEP', exerciseId: 'curl', step: 2.5, at: T0 });
    expect(phone.exercises.find((e) => e.id === 'curl')).toMatchObject({ weightStep: 2.5, updatedAt: T0 });
    expect(weightStepInfo(mergeStates(initialState(), phone), 'curl')).toEqual({ step: 2.5, source: 'own' });
    expect(weightStep(loadState(JSON.stringify(phone))!, 'curl')).toBe(2.5);
    const cleared = trackedReducer(phone, { type: 'SET_WEIGHT_STEP', exerciseId: 'curl', at: T0 + 1000 });
    expect(weightStepInfo(mergeStates(phone, cleared), 'curl').source).toBe('suggested');
  });
});

describe('vægtspring i opvarmning og procenttabel (#438)', () => {
  it('procenttabellen for en maskine runder til springet; stangøvelser bruger stadig skiverne', () => {
    let s = reducer(initialState(), { type: 'SET_TESTED_1RM', exerciseId: 'leg-press', weight: 133 });
    const rows = percentTable(s, 'leg-press');
    expect(rows).toHaveLength(10);
    expect(rows.every((r) => r.weight % 5 === 0)).toBe(true);
    expect(rows[0].weight).toBe(125);
    s = reducer(s, { type: 'SET_WEIGHT_STEP', exerciseId: 'leg-press', step: 2 });
    expect(percentTable(s, 'leg-press')[0].weight).toBe(126);
    s = reducer(s, { type: 'SET_TESTED_1RM', exerciseId: 'bench', weight: 100 });
    expect(percentTable(s, 'bench').find((r) => r.pct === 80)!.weight).toBe(80);
    expect(usesPlates(s, 'bench')).toBe(true);
    expect(usesPlates(s, 'leg-press')).toBe(false);
  });

  it('opvarmning for en håndvægtsøvelse runder til springet og starter ikke ved stangen', () => {
    expect(warmupSetsByStep(30, 2)).toEqual([
      { weight: 12, reps: 8 },
      { weight: 18, reps: 5 },
      { weight: 24, reps: 3 },
    ]);
    expect(warmupSetsByStep(4, 2)).toEqual([{ weight: 2, reps: 8 }]);
    const s = initialState();
    expect(warmupSetsFor(30, s, 'kg', 'curl').map((w) => w.weight)).toEqual([12, 18, 24]);
    expect(warmupSetsFor(100, s, 'kg', 'bench')[0]).toEqual({ weight: 20, reps: 10 });
  });
});

describe('"−"/"+" ved vægtfeltet (#439)', () => {
  function active(exerciseId: string, base: AppState = initialState()) {
    let s = reducer(base, { type: 'START_WORKOUT', now: T0 });
    s = reducer(s, { type: 'ADD_EXERCISES', exerciseIds: [exerciseId] });
    const we = s.active!.exercises[0];
    return { s, weId: we.id, setId: we.sets[0].id };
  }
  const weightOf = (s: AppState, i = 0) => s.active!.exercises[0].sets[i].weight;

  it('flytter præcis ét spring og runder til springet', () => {
    expect(bumpWeightValue(61, 1, 2.5)).toBe(62.5);
    expect(bumpWeightValue(61, -1, 2.5)).toBe(60);
    expect(bumpWeightValue(60, 1, 2.5)).toBe(62.5);
    expect(bumpWeightValue(62.5, -1, 2.5)).toBe(60);
    expect(bumpWeightValue(20, 1, 2)).toBe(22);
    expect(bumpWeightValue(0.1 + 0.2, 1, 0.1)).toBe(0.4);
    expect(bumpWeightValue(2, -1, 2.5)).toBe(0);
    expect(bumpWeightValue(0, -1, 2.5)).toBe(0);
    expect(bumpWeightValue(0, -1, 2.5, true)).toBe(-2.5);
    expect(bumpWeightValue(null, 1, 2)).toBe(2);
    expect(weightStepLb(2.5)).toBe(5);
    expect(weightStepLb(1.25)).toBe(2.5);
  });

  it('BUMP_WEIGHT: 61 kg på bænkpres → 62,5 og tilbage til 60', () => {
    let { s, weId, setId } = active('bench');
    s = reducer(s, { type: 'UPDATE_SET', weId, setId, patch: { weight: '61' } });
    s = reducer(s, { type: 'BUMP_WEIGHT', weId, setId, dir: 1 });
    expect(weightOf(s)).toBe('62,5');
    s = reducer(s, { type: 'BUMP_WEIGHT', weId, setId, dir: -1 });
    s = reducer(s, { type: 'BUMP_WEIGHT', weId, setId, dir: -1 });
    expect(weightOf(s)).toBe('57,5');
  });

  it('bruger øvelsens eget spring og starter et tomt felt fra forrige sæt eller ét spring', () => {
    let { s, weId, setId } = active('curl');
    s = reducer(s, { type: 'BUMP_WEIGHT', weId, setId, dir: -1 });
    expect(weightOf(s)).toBe(''); // intet at gå ned fra
    s = reducer(s, { type: 'BUMP_WEIGHT', weId, setId, dir: 1 });
    expect(weightOf(s)).toBe('2');
    s = reducer(s, { type: 'UPDATE_SET', weId, setId, patch: { weight: '20' } });
    s = reducer(s, { type: 'ADD_SET', weId });
    const second = s.active!.exercises[0].sets[1];
    s = reducer(s, { type: 'UPDATE_SET', weId, setId: second.id, patch: { weight: '' } });
    s = reducer(s, { type: 'BUMP_WEIGHT', weId, setId: second.id, dir: 1 });
    expect(weightOf(s, 1)).toBe('20');
    s = reducer(s, { type: 'SET_WEIGHT_STEP', exerciseId: 'curl', step: 1 });
    s = reducer(s, { type: 'BUMP_WEIGHT', weId, setId: second.id, dir: 1 });
    expect(weightOf(s, 1)).toBe('21');
  });

  it('kropsvægt kan gå under 0 (assistance), andre øvelser stopper ved 0', () => {
    let { s, weId, setId } = active('pullup');
    s = reducer(s, { type: 'BUMP_WEIGHT', weId, setId, dir: -1 });
    expect(weightOf(s)).toBe('-2,5');
    s = reducer(s, { type: 'BUMP_WEIGHT', weId, setId, dir: 1 });
    s = reducer(s, { type: 'BUMP_WEIGHT', weId, setId, dir: 1 });
    expect(weightOf(s)).toBe('2,5');
  });

  it('i pund går knapperne 5 lb ad gangen og gemmer kg', () => {
    let { s, weId, setId } = active('bench', { ...initialState(), unit: 'lb' });
    s = reducer(s, { type: 'UPDATE_SET', weId, setId, patch: { weight: '102.0582' } }); // 225 lb
    s = reducer(s, { type: 'BUMP_WEIGHT', weId, setId, dir: 1 });
    expect(Math.round(Number(weightOf(s)) / 0.45359237)).toBe(230);
  });

  it('indstillingen "Vægtknapper" er slået til som standard, også for gamle data', () => {
    expect(initialState().weightButtons).toBe(true);
    const { weightButtons: _w, ...old } = initialState();
    expect(loadState(JSON.stringify(old)).weightButtons).toBe(true);
    const off = reducer(initialState(), { type: 'SET_WEIGHT_BUTTONS', on: false });
    expect(off.weightButtons).toBe(false);
    expect(loadState(JSON.stringify(off)).weightButtons).toBe(false);
  });
});
