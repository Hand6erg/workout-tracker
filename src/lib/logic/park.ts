// "Maskinen er optaget" (#627): park an exercise until the machine is free, and bring it back.

import type { Workout, WorkoutExercise } from '../types';

/** Indekserne (fra–til, inkl.) for øvelsen og hele dens supersæt (øvelser i træk med samme supersetId) */
function blockRange(list: WorkoutExercise[], weId: string): [number, number] | null {
  const i = list.findIndex((e) => e.id === weId);
  if (i < 0) return null;
  const sid = list[i].supersetId;
  let a = i;
  let b = i;
  if (sid) {
    while (a > 0 && list[a - 1].supersetId === sid) a--;
    while (b < list.length - 1 && list[b + 1].supersetId === sid) b++;
  }
  return [a, b];
}

function withParked(e: WorkoutExercise, parked: boolean): WorkoutExercise {
  if (parked) return { ...e, parked: true };
  const { parked: _p, ...rest } = e;
  return rest;
}

/** Flytter øvelsen (og dens supersæt) til sidst og markerer den som "venter" */
export function parkExercise(list: WorkoutExercise[], weId: string): WorkoutExercise[] {
  const r = blockRange(list, weId);
  if (!r) return list;
  const block = list.slice(r[0], r[1] + 1).map((e) => withParked(e, true));
  return [...list.slice(0, r[0]), ...list.slice(r[1] + 1), ...block];
}

/**
 * Henter øvelsen (og dens supersæt) tilbage: lige efter den sidste øvelse med et afkrydset sæt – "hvor man er nu" –
 * eller øverst, hvis intet er krydset af endnu. Andre parkerede øvelser tæller ikke som "hvor man er".
 */
export function unparkExercise(list: WorkoutExercise[], weId: string): WorkoutExercise[] {
  const r = blockRange(list, weId);
  if (!r) return list;
  const block = list.slice(r[0], r[1] + 1).map((e) => withParked(e, false));
  const rest = [...list.slice(0, r[0]), ...list.slice(r[1] + 1)];
  let at = 0;
  for (let k = rest.length - 1; k >= 0; k--) {
    if (!rest[k].parked && rest[k].sets.some((s) => s.done)) {
      // Lander aldrig midt i et supersæt: spring resten af det supersæt over
      const sid = rest[k].supersetId;
      at = k + 1;
      while (sid && at < rest.length && rest[at].supersetId === sid) at++;
      break;
    }
  }
  return [...rest.slice(0, at), ...block, ...rest.slice(at)];
}

/** Parkerede øvelser, der stadig har sæt tilbage, i rækkefølge */
export function waitingExercises(active: Pick<Workout, 'exercises'> | null | undefined): WorkoutExercise[] {
  return (active?.exercises ?? []).filter((e) => e.parked && e.sets.some((s) => !s.done));
}

/** "Du mangler stadig Bænkpres" / "… Bænkpres, Squat og Dødløft" (#629) – null, når intet venter */
export function waitingReminder(names: string[]): string | null {
  const list = names.filter((n) => n.trim());
  if (!list.length) return null;
  const joined = list.length === 1 ? list[0] : `${list.slice(0, -1).join(', ')} og ${list[list.length - 1]}`;
  return `Du mangler stadig ${joined}`;
}
