// Reps i reserve (#677): vis og indtast anstrengelse som RPE (6–10) eller RIR (0–4+).
// Sæt gemmer altid RPE, så et skift af skala aldrig ændrer eller mister gamle data.
import type { EffortScale } from '../types';
import { parseRpe } from './progression';

export function isEffortScale(v: unknown): v is EffortScale {
  return v === 'rpe' || v === 'rir';
}

/** Den valgte skala – gamle data uden valg er RPE */
export function effortScaleOf(state: { effortScale?: EffortScale }): EffortScale {
  return isEffortScale(state.effortScale) ? state.effortScale : 'rpe';
}

/** Navnet på skalaen, fx til kolonneoverskrift og feltnavn: "RPE" / "RIR" */
export function effortName(scale: EffortScale): string {
  return scale === 'rir' ? 'RIR' : 'RPE';
}

/** Hint ved en ugyldig værdi: "RPE 6–10" / "RIR 0–4" */
export function effortRangeText(scale: EffortScale): string {
  return scale === 'rir' ? 'RIR 0–4' : 'RPE 6–10';
}

/** RIR → RPE: 0 = 10, 1 = 9, 2 = 8, 3 = 7, 4 og derover = 6 (halve trin følger med) */
export function rirToRpe(rir: number): number {
  return Math.max(6, Math.min(10, 10 - rir));
}

/** RPE → RIR. RPE 6 betyder "4 eller flere" – se `formatEffortValue`. */
export function rpeToRir(rpe: number): number {
  return Math.max(0, Math.min(4, 10 - rpe));
}

/** Læser en RIR-indtastning: 0–4 i halve trin (komma eller punktum) eller "4+". Alt andet → null. */
export function parseRir(text: string | undefined): number | null {
  const t = (text ?? '').trim().replace(',', '.');
  if (t === '4+') return 4;
  if (!/^\d+(\.\d+)?$/.test(t)) return null;
  const n = Number(t);
  return n >= 0 && n <= 4 && Number.isInteger(n * 2) ? n : null;
}

/** Det brugeren skrev → den gemte RPE-tekst ("8", "8.5"). Tomt eller ugyldigt → '' (gemmes ikke). */
export function parseEffort(text: string | undefined, scale: EffortScale): string {
  if (scale === 'rir') {
    const rir = parseRir(text);
    return rir === null ? '' : String(rirToRpe(rir));
  }
  const rpe = parseRpe(text);
  return rpe === null ? '' : String(rpe);
}

/** Om en indtastning er gyldig på skalaen (tom er gyldig = ingen værdi) */
export function isValidEffort(text: string | undefined, scale: EffortScale): boolean {
  return (text ?? '').trim() === '' || parseEffort(text, scale) !== '';
}

/** Kun tallet på skalaen, fx "8,5" (RPE) eller "4+" (RIR). Ugyldig eller tom RPE → ''. */
export function formatEffortValue(rpe: string | undefined, scale: EffortScale): string {
  const n = parseRpe(rpe);
  if (n === null) return '';
  if (scale === 'rir') {
    if (n <= 6) return '4+';
    return String(rpeToRir(n)).replace('.', ',');
  }
  return String(n).replace('.', ',');
}

/** Gemt RPE som tekst på den valgte skala: "RPE 8" / "RIR 2". Ugyldig eller tom → ''. */
export function formatEffort(rpe: string | undefined, scale: EffortScale): string {
  const v = formatEffortValue(rpe, scale);
  return v ? `${effortName(scale)} ${v}` : '';
}

/** Forklaring i progressionsforslaget (#679): " (RPE 10)" / " (RIR 0)". Ingen værdi → ''. */
export function progressionEffortText(rpe: number | undefined, scale: EffortScale): string {
  if (rpe === undefined) return '';
  const t = formatEffort(String(rpe), scale);
  return t ? ` (${t})` : '';
}

/** Kort form i "Kopiér som tekst" (#679): " @8" (RPE) / " @RIR 2". Ugyldig eller tom → ''. */
export function compactEffortText(rpe: string | undefined, scale: EffortScale): string {
  const v = formatEffortValue(rpe, scale);
  if (!v) return '';
  return scale === 'rir' ? ` @RIR ${v}` : ` @${v}`;
}

/** Valgene i Profil (#678) */
export const EFFORT_SCALES: { id: EffortScale; label: string }[] = [
  { id: 'rpe', label: 'RPE (1–10)' },
  { id: 'rir', label: 'RIR – reps i reserve' },
];
