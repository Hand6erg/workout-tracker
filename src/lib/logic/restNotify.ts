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
