// Home screen shortcuts (#532): "Start tom træning", "Næste i programmet" and "Log kropsvægt"
// open the app with `?action=…`. These pure functions decide what that action should do.

import type { AppState } from '../types';
import { nextInProgram } from './goals';

export const START_ACTIONS = ['start-empty', 'start-next', 'log-weight'] as const;
export type StartAction = (typeof START_ACTIONS)[number];

/** Reads `?action=` from the address (e.g. `location.search`). Unknown or missing values give null. */
export function parseStartAction(search: string): StartAction | null {
  let value: string | null = null;
  try {
    value = new URLSearchParams(search).get('action');
  } catch {
    return null;
  }
  return value && (START_ACTIONS as readonly string[]).includes(value) ? (value as StartAction) : null;
}

export type StartActionResult =
  /** A workout is already running: just open it, never replace it */
  | { kind: 'open-active' }
  /** Start a workout – from a template, or empty when templateId is missing */
  | { kind: 'start'; templateId?: string }
  /** Open the body weight entry */
  | { kind: 'log-weight' };

/** What the app should do for a shortcut action. A running workout is always kept and just opened. */
export function resolveStartAction(state: AppState, action: StartAction | null): StartActionResult | null {
  if (!action) return null;
  if (state.active) return { kind: 'open-active' };
  if (action === 'log-weight') return { kind: 'log-weight' };
  if (action === 'start-next') {
    const tpl = nextInProgram(state);
    return tpl ? { kind: 'start', templateId: tpl.id } : { kind: 'start' };
  }
  return { kind: 'start' };
}
