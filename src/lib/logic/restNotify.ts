// Lock-screen rest alert (#883): the notification text for a finished rest and when to show it.

import type { AppState, Workout } from '../types';
import { firstSetInOrder } from './order';

/** Tag for the notification, so a new alert replaces the previous one instead of stacking up */
export const REST_NOTIFY_TAG = 'loeft-rest-done';

export interface RestNotification {
  title: string;
  body: string;
  tag: string;
}

/**
 * The notification for a finished rest: "Pausen er slut" and the next unfinished set, e.g. "Bænkpres – sæt 3".
 * Without a next set the body names the exercise just done (`lastExerciseId`), or is empty when nothing is known.
 */
export function restNotification(
  workout: Pick<Workout, 'exercises'> | null,
  exercises: AppState['exercises'],
  lastExerciseId?: string,
): RestNotification {
  const name = (id: string) => exercises.find((e) => e.id === id)?.name ?? '';
  let body = '';
  const next = workout ? firstSetInOrder(workout, (s) => !s.done) : null;
  if (workout && next) {
    const we = workout.exercises.find((e) => e.id === next.weId)!;
    const n = we.sets.findIndex((s) => s.id === next.setId) + 1;
    body = `${name(we.exerciseId)} – sæt ${n}`;
  } else if (lastExerciseId) {
    body = name(lastExerciseId);
  }
  return { title: 'Pausen er slut', body, tag: REST_NOTIFY_TAG };
}

/** Browser notification permission, or 'unsupported' when the browser has no notifications */
export type NotifyPermission = 'granted' | 'denied' | 'default' | 'unsupported';

/**
 * Should a lock-screen alert be shown now? Only when the setting is on, permission is granted,
 * the rest timer actually ended (not skipped) and the app is hidden – on screen the normal beep is enough.
 */
export function shouldNotifyRest(opts: {
  enabled: boolean | undefined;
  permission: NotifyPermission;
  restEnded: boolean;
  hidden: boolean;
}): boolean {
  return opts.enabled === true && opts.permission === 'granted' && opts.restEnded && opts.hidden;
}

/**
 * The short Danish hint under the "Besked på låseskærmen" switch (#884) when notifications can't be used,
 * or null when they can. `platform` comes from `installPlatform` – on iPhone/iPad notifications only work in the installed app.
 */
export function restNotifyHint(permission: NotifyPermission, platform: 'installed' | 'ios' | 'android' | 'other'): string | null {
  if (permission === 'unsupported' && platform === 'ios') {
    return 'På iPhone virker beskeder kun i den installerede app – vælg Del › Føj til hjemmeskærm. Lyd og vibration bruges stadig.';
  }
  if (permission === 'unsupported') return 'Din browser understøtter ikke beskeder – lyd og vibration bruges stadig.';
  if (permission === 'denied') {
    return 'Din browser tillader ikke beskeder – lyd og vibration bruges stadig. Du kan give lov i browserens indstillinger.';
  }
  return null;
}

/** The sample notification behind "Test besked" */
export function sampleRestNotification(): RestNotification {
  return { title: 'Pausen er slut', body: 'Bænkpres – sæt 3', tag: REST_NOTIFY_TAG };
}
