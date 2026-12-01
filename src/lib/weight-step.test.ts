import { describe, expect, it } from 'vitest';
import {
  initialState,
  loadState,
  mergeStates,
  progressionHint,
  reducer,
  roundToStep,
  trackedReducer,
  weightStep,
  weightStepInfo,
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
