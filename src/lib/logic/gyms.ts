// Gym profiles 1/4 (#502): several gyms, each with its own bar, plates and missing equipment.
// `state.barWeight` / `state.plates` always mirror the active gym, so every plate, warm-up and
// rounding helper that reads them keeps working unchanged.

import { EQUIPMENT } from '../types';
import type { AppState, Equipment, Exercise, Gym } from '../types';
import { DEFAULT_BAR, DEFAULT_PLATES, uid } from './core';

/** Navnet på træningsstedet, gamle data får (#502) */
export const DEFAULT_GYM_NAME = 'Mit gym';
/** Fast id på det første træningssted, så to enheder med gamle data får samme sted */
export const DEFAULT_GYM_ID = 'gym-default';
/** Højeste stangvægt i kg (samme grænse som "Stangvægt") */
const MAX_BAR = 50;

type GymState = Pick<AppState, 'barWeight' | 'plates'> & Partial<Pick<AppState, 'gyms' | 'activeGymId'>>;

export type GymAction =
  | { type: 'ADD_GYM'; name: string; id?: string; barWeight?: number; plates?: number[]; missingEquipment?: Equipment[] }
  | { type: 'UPDATE_GYM'; gymId: string; patch: Partial<Omit<Gym, 'id'>> }
  | { type: 'REMOVE_GYM'; gymId: string }
  | { type: 'SELECT_GYM'; gymId: string };

export const GYM_ACTIONS = new Set<string>(['ADD_GYM', 'UPDATE_GYM', 'REMOVE_GYM', 'SELECT_GYM']);

function validBar(w: unknown): w is number {
  return typeof w === 'number' && Number.isFinite(w) && w > 0 && w <= MAX_BAR;
}

/** Gyldige skiver (kendte størrelser, uden dubletter, tungeste først) – eller null hvis ingen er tilbage */
function cleanPlates(plates: unknown): number[] | null {
  if (!Array.isArray(plates)) return null;
  const ok = [...new Set(plates.filter((p): p is number => typeof p === 'number' && DEFAULT_PLATES.includes(p)))];
  return ok.length ? ok.sort((a, b) => b - a) : null;
}

function cleanEquipment(list: unknown): Equipment[] {
  if (!Array.isArray(list)) return [];
  return EQUIPMENT.filter((e) => list.includes(e));
}

/** Det første træningssted ud fra den nuværende stang og skiver – så intet ændrer sig for eksisterende brugere */
export function defaultGym(state: Pick<AppState, 'barWeight' | 'plates'>): Gym {
  return {
    id: DEFAULT_GYM_ID,
    name: DEFAULT_GYM_NAME,
    barWeight: validBar(state.barWeight) ? state.barWeight : DEFAULT_BAR,
    plates: cleanPlates(state.plates) ?? [...DEFAULT_PLATES],
    missingEquipment: [],
  };
}

/**
 * Træningssteder ved indlæsning (#502): ugyldige fjernes; uden nogen fås ét "Mit gym" med den gamle
 * stang og skiver. Det valgte sted findes altid, og `barWeight`/`plates` følger det.
 */
export function cleanGyms(state: Pick<AppState, 'barWeight' | 'plates'> & { gyms?: unknown; activeGymId?: unknown }): Pick<AppState, 'gyms' | 'activeGymId' | 'barWeight' | 'plates'> {
  const seen = new Set<string>();
  const gyms: Gym[] = [];
  for (const g of Array.isArray(state.gyms) ? (state.gyms as Partial<Gym>[]) : []) {
    if (!g || typeof g.id !== 'string' || !g.id || seen.has(g.id) || typeof g.name !== 'string' || !g.name.trim()) continue;
    const plates = cleanPlates(g.plates);
    if (!validBar(g.barWeight) || !plates) continue;
    seen.add(g.id);
    gyms.push({ id: g.id, name: g.name.trim(), barWeight: g.barWeight, plates, missingEquipment: cleanEquipment(g.missingEquipment) });
  }
  if (!gyms.length) gyms.push(defaultGym(state));
  const active = gyms.find((g) => g.id === state.activeGymId) ?? gyms[0];
  return { gyms, activeGymId: active.id, barWeight: active.barWeight, plates: [...active.plates] };
}

/** Det valgte træningssted (#502). Uden gemte steder bygges det af stang og skiver. */
export function currentGym(state: GymState): Gym {
  const gyms = state.gyms ?? [];
  return gyms.find((g) => g.id === state.activeGymId) ?? gyms[0] ?? defaultGym(state);
}

/** Vælg et sted: dets stang og skiver bliver de aktuelle */
function select(state: AppState, gym: Gym, gyms: Gym[]): AppState {
  return { ...state, gyms, activeGymId: gym.id, barWeight: gym.barWeight, plates: [...gym.plates] };
}

/** Tilføj, ret, fjern og vælg træningssteder (#502) */
export function reduceGym(state: AppState, action: GymAction): AppState {
  const gyms = state.gyms?.length ? state.gyms : [currentGym(state)];
  const active = currentGym({ ...state, gyms });
  switch (action.type) {
    case 'ADD_GYM': {
      const name = action.name.trim();
      if (!name) return state;
      const id = action.id ?? uid();
      if (gyms.some((g) => g.id === id)) return state;
      const gym: Gym = {
        id,
        name,
        barWeight: validBar(action.barWeight) ? action.barWeight : active.barWeight,
        plates: cleanPlates(action.plates) ?? [...active.plates],
        missingEquipment: cleanEquipment(action.missingEquipment),
      };
      return { ...state, gyms: [...gyms, gym], activeGymId: active.id };
    }
    case 'UPDATE_GYM': {
      const old = gyms.find((g) => g.id === action.gymId);
      if (!old) return state;
      const p = action.patch;
      const name = typeof p.name === 'string' ? p.name.trim() : old.name;
      const gym: Gym = {
        id: old.id,
        name: name || old.name,
        barWeight: p.barWeight === undefined ? old.barWeight : validBar(p.barWeight) ? p.barWeight : old.barWeight,
        plates: p.plates === undefined ? old.plates : (cleanPlates(p.plates) ?? old.plates),
        missingEquipment: p.missingEquipment === undefined ? old.missingEquipment : cleanEquipment(p.missingEquipment),
      };
      const next = gyms.map((g) => (g.id === gym.id ? gym : g));
      return gym.id === active.id ? select(state, gym, next) : { ...state, gyms: next, activeGymId: active.id };
    }
    case 'REMOVE_GYM': {
      if (gyms.length <= 1 || !gyms.some((g) => g.id === action.gymId)) return state;
      const next = gyms.filter((g) => g.id !== action.gymId);
      return select(state, action.gymId === active.id ? next[0] : active, next);
    }
    case 'SELECT_GYM': {
      const gym = gyms.find((g) => g.id === action.gymId);
      if (!gym) return state;
      // Skiftes sted midt i en træning, hører træningen til det nye sted (#504)
      const next = select(state, gym, gyms);
      return state.active ? { ...next, active: { ...state.active, gymId: gym.id } } : next;
    }
  }
}

/**
 * Efter enhver handling (#502): ændres stang eller skiver i kg ("Stangvægt"/skiverne i Profil), gemmes
 * det på det valgte sted; en ny træning får det valgte steds id.
 */
export function withGymSync(prev: AppState, next: AppState, actionType: string): AppState {
  if (next === prev) return next;
  let out = next;
  if ((actionType === 'SET_BAR_WEIGHT' || actionType === 'TOGGLE_PLATE') && (next.barWeight !== prev.barWeight || next.plates !== prev.plates)) {
    const gyms = next.gyms?.length ? next.gyms : [currentGym(next)];
    const active = currentGym({ ...next, gyms });
    out = {
      ...out,
      gyms: gyms.map((g) => (g.id === active.id ? { ...g, barWeight: next.barWeight, plates: [...next.plates] } : g)),
      activeGymId: active.id,
    };
  }
  if (!prev.active && out.active && !out.active.gymId) {
    out = { ...out, active: { ...out.active, gymId: currentGym(out).id } };
  }
  return out;
}

/**
 * Navnet på stedet, en træning blev lavet på (#504) – kun når man har mere end ét sted.
 * Ukendte eller slettede steder giver null.
 */
export function gymTag(state: Partial<Pick<AppState, 'gyms'>>, gymId: string | undefined): string | null {
  const gyms = state.gyms ?? [];
  if (gyms.length < 2 || !gymId) return null;
  return gyms.find((g) => g.id === gymId)?.name ?? null;
}

/** Om stedvælgeren skal vises (#504): kun med mere end ét sted */
export function showGymPicker(state: Partial<Pick<AppState, 'gyms'>>): boolean {
  return (state.gyms?.length ?? 0) > 1;
}

/**
 * Mangler det valgte træningssted udstyret til øvelsen? (#505) – så den kan gråtones og sorteres
 * sidst i øvelsesvælgeren. Øvelsen kan stadig tilføjes.
 */
export function gymLacks(state: GymState, exercise: Pick<Exercise, 'equipment'>): boolean {
  return currentGym(state).missingEquipment.includes(exercise.equipment);
}

/** Øvelser med udstyret på stedet først, resten bagefter – ellers samme rækkefølge (#505) */
export function availableFirst<T extends Pick<Exercise, 'equipment'>>(state: GymState, list: T[]): T[] {
  const missing = currentGym(state).missingEquipment;
  if (!missing.length) return list;
  return [...list.filter((e) => !missing.includes(e.equipment)), ...list.filter((e) => missing.includes(e.equipment))];
}
