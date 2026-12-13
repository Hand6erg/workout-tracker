import { useEffect, useRef } from 'react';
import {
  intervalCues,
  restAlertDue,
  restNotification,
  shouldNotifyRest,
  type IntervalCueKind,
  type RestAlert,
  type RestAlertsFired,
} from './logic';
import { notifyPermission, showNotification } from './notify';
import { useStore } from './store';
import type { RestTimer } from './types';

/* Pausealarm (#80): vibration og bip med browserens egne funktioner. Gør ingenting, hvor de ikke findes. */

type AudioCtor = typeof AudioContext;
let audio: AudioContext | null = null;

function getAudio(): AudioContext | null {
  if (audio) return audio;
  const w = window as unknown as { AudioContext?: AudioCtor; webkitAudioContext?: AudioCtor };
  const Ctor = w.AudioContext ?? w.webkitAudioContext;
  if (!Ctor) return null;
  try {
    audio = new Ctor();
  } catch {
    audio = null;
  }
  return audio;
}

/** Telefoner tillader kun lyd efter et tryk – så vi "låser lyden op" ved første tryk i appen. */
export function unlockAudio() {
  const ctx = getAudio();
  if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
}

export function vibrate(pattern: number | number[]) {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate(pattern);
  } catch {
    /* ikke understøttet */
  }
}

export function beep(freq = 880, seconds = 0.5) {
  const ctx = getAudio();
  if (!ctx) return;
  try {
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.4, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + seconds + 0.05);
  } catch {
    /* ikke understøttet */
  }
}

const STALE_MS = 5000;
export const WARNING_VIBRATION = 200;
export const DONE_VIBRATION = [300, 150, 300, 150, 500];

export function playRestAlert(alert: RestAlert, opts: { sound: boolean; vibrate: boolean }) {
  if (alert === 'warning') {
    if (opts.vibrate) vibrate(WARNING_VIBRATION);
    return;
  }
  if (opts.vibrate) vibrate(DONE_VIBRATION);
  if (opts.sound) beep();
}

function appHidden(): boolean {
  return typeof document !== 'undefined' && document.visibilityState === 'hidden';
}

/** Holder øje med pausetimeren og giver advarsel (10 s før) og alarm (ved 0), mens appen er åben. */
export function useRestAlerts() {
  const { state } = useStore();
  const fired = useRef<RestAlertsFired | null>(null);
  const settings = useRef({ sound: state.restSound, vibrate: state.restVibrate });
  settings.current = { sound: state.restSound, vibrate: state.restVibrate };
  const rest = state.rest;

  // Besked på låseskærmen (#885): højst én pr. pause (husket på pausens sluttidspunkt)
  const notified = useRef<number | null>(null);
  const notifyCtx = useRef({ enabled: state.restNotify, active: state.active, exercises: state.exercises });
  notifyCtx.current = { enabled: state.restNotify, active: state.active, exercises: state.exercises };
  const notifyRef = useRef((r: RestTimer) => {
    if (notified.current === r.endsAt) return;
    const ctx = notifyCtx.current;
    const ok = shouldNotifyRest({
      enabled: ctx.enabled,
      permission: notifyPermission(),
      restEnded: Date.now() >= r.endsAt,
      hidden: appHidden(),
    });
    if (!ok) return;
    notified.current = r.endsAt;
    const last = ctx.active?.exercises.filter((e) => e.sets.some((s) => s.done)).at(-1)?.exerciseId;
    void showNotification(restNotification(ctx.active, ctx.exercises, last));
  });

  // Når appen går i baggrunden under en pause, planlægges beskeden til pausens slut, så den kommer,
  // selv om sidens normale tik er sat på pause. Den aflyses, når pausen springes over/ændres, eller appen kommer frem igen.
  useEffect(() => {
    if (!rest) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const schedule = () => {
      clearTimeout(timer);
      timer = undefined;
      if (!appHidden()) return;
      const left = rest.endsAt - Date.now();
      if (left < -STALE_MS) return;
      timer = setTimeout(() => notifyRef.current(rest), Math.max(0, left) + 50);
    };
    schedule();
    document.addEventListener('visibilitychange', schedule);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', schedule);
    };
  }, [rest]);

  useEffect(() => {
    const onTap = () => unlockAudio();
    window.addEventListener('pointerdown', onTap, { once: true });
    return () => window.removeEventListener('pointerdown', onTap);
  }, []);

  useEffect(() => {
    const check = () => {
      const now = Date.now();
      const r = restAlertDue(rest, now, fired.current);
      fired.current = r.fired;
      // En pause, der sluttede for længe siden (fx app genåbnet), giver ingen alarm.
      const stale = rest && now - rest.endsAt > STALE_MS;
      if (r.alert && !stale) playRestAlert(r.alert, settings.current);
      if (r.alert === 'done' && !stale && rest) notifyRef.current(rest);
    };
    check();
    if (!rest) return;
    const t = setInterval(check, 250);
    return () => clearInterval(t);
  }, [rest]);
}

/** Bip og vibration for intervaltimeren (#330) – samme lyd- og vibrationsindstillinger som pausealarmen */
export function playIntervalCue(kind: IntervalCueKind, opts: { sound: boolean; vibrate: boolean }) {
  if (kind === 'count') {
    if (opts.vibrate) vibrate(80);
    if (opts.sound) beep(660, 0.15);
  } else if (kind === 'phase') {
    if (opts.vibrate) vibrate(300);
    if (opts.sound) beep(990, 0.4);
  } else {
    if (opts.vibrate) vibrate(DONE_VIBRATION);
    if (opts.sound) beep(880, 1.2);
  }
}

/** Nedtællingens bip for tidssæt (#554): korte bip ved 3, 2, 1 og et langt ved målet */
export function playCountdownCue(cue: 3 | 2 | 1 | 0, opts: { sound: boolean; vibrate: boolean }) {
  if (cue > 0) {
    if (opts.vibrate) vibrate(80);
    if (opts.sound) beep(660, 0.15);
  } else {
    if (opts.vibrate) vibrate(DONE_VIBRATION);
    if (opts.sound) beep(880, 0.8);
  }
}

/** Giver intervaltimerens bip (3-2-1, faseskift, slut), mens den kører. Gamle bip (fx efter skærm slukket) springes over. */
export function useIntervalCues() {
  const { state } = useStore();
  const settings = useRef({ sound: state.restSound, vibrate: state.restVibrate });
  settings.current = { sound: state.restSound, vibrate: state.restVibrate };
  const run = state.interval;

  useEffect(() => {
    if (!run) return;
    let prev = Date.now();
    const t = setInterval(() => {
      const now = Date.now();
      for (const cue of intervalCues(run.config, run.startedAt, prev, now)) {
        if (now - (run.startedAt + cue.at * 1000) <= STALE_MS) playIntervalCue(cue.kind, settings.current);
      }
      prev = now;
    }, 200);
    return () => clearInterval(t);
  }, [run]);
}
