// Weight steps per exercise (#437): how much the weight goes up in one step.

import type { AppState, Equipment, Exercise } from '../types';

export const MIN_WEIGHT_STEP = 0.25;
export const MAX_WEIGHT_STEP = 20;

/** Forslag til vægtspring ud fra udstyret (kg) */
export const DEFAULT_WEIGHT_STEPS: Record<Equipment, number> = {
  Håndvægt: 2,
  Stang: 2.5,
  Maskine: 5,
  Kabel: 2.5,
  Kropsvægt: 2.5,
};

/** Et gyldigt vægtspring (0,25–20 kg, afrundet til 2 decimaler), ellers null */
export function validWeightStep(step: number | undefined): number | null {
  if (step === undefined || !Number.isFinite(step)) return null;
  const s = Math.round(step * 100) / 100;
  return s >= MIN_WEIGHT_STEP && s <= MAX_WEIGHT_STEP ? s : null;
}

export function suggestedWeightStep(ex: Pick<Exercise, 'equipment'> | undefined): number {
  return (ex && DEFAULT_WEIGHT_STEPS[ex.equipment]) ?? 2.5;
}

/** Vægtspringet for en øvelse: eget spring, ellers forslaget ud fra udstyret */
export function weightStepInfo(state: Pick<AppState, 'exercises'>, exerciseId: string): { step: number; source: 'own' | 'suggested' } {
  const ex = state.exercises.find((e) => e.id === exerciseId);
  const own = validWeightStep(ex?.weightStep);
  if (own !== null) return { step: own, source: 'own' };
  return { step: suggestedWeightStep(ex), source: 'suggested' };
}

export function weightStep(state: Pick<AppState, 'exercises'>, exerciseId: string): number {
  return weightStepInfo(state, exerciseId).step;
}

/** Nærmeste multiplum af springet (aldrig under 0, uden flydende-komma-støj som 62,49999) */
export function roundToStep(weight: number, step: number): number {
  if (!Number.isFinite(weight) || weight <= 0) return 0;
  if (!(step > 0)) return Math.round(weight * 100) / 100;
  const n = Math.round(Math.round((weight / step) * 1e6) / 1e6);
  return Math.max(0, Math.round(n * step * 100) / 100);
}
