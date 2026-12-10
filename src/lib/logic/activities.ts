// Other activities (#804): runs, walks, football, yoga … logged next to the workouts.
// They never count in lifting volume, records or strength stats – only (optionally) in the weekly goal and streak.

import type { Activity, ActivityKind, AppState } from '../types';

export const ACTIVITY_KINDS: ActivityKind[] = ['løb', 'gåtur', 'cykling', 'svømning', 'fodbold', 'yoga', 'andet'];

/** Ikon og navn for hver slags aktivitet */
export const ACTIVITY_INFO: Record<ActivityKind, { icon: string; name: string }> = {
  løb: { icon: '🏃', name: 'Løb' },
  gåtur: { icon: '🚶', name: 'Gåtur' },
  cykling: { icon: '🚴', name: 'Cykling' },
  svømning: { icon: '🏊', name: 'Svømning' },
  fodbold: { icon: '⚽', name: 'Fodbold' },
  yoga: { icon: '🧘', name: 'Yoga' },
  andet: { icon: '✨', name: 'Andet' },
};

/** Længste aktivitet, der kan gemmes (minutter) */
export const ACTIVITY_MAX_MINUTES = 24 * 60;
/** Længste note på en aktivitet */
export const ACTIVITY_NOTE_MAX = 200;

export function isActivityKind(v: unknown): v is ActivityKind {
  return ACTIVITY_KINDS.includes(v as ActivityKind);
}

/** En gyldig aktivitet (hele minutter 1–1440, kendt slags, gyldigt tidspunkt), eller null */
export function cleanActivity(v: unknown): Activity | null {
  if (!v || typeof v !== 'object') return null;
  const a = v as Partial<Activity>;
  if (typeof a.id !== 'string' || !a.id || !isActivityKind(a.kind)) return null;
  if (typeof a.startedAt !== 'number' || !Number.isFinite(a.startedAt) || a.startedAt <= 0) return null;
  if (typeof a.minutes !== 'number' || !Number.isFinite(a.minutes)) return null;
  const minutes = Math.round(a.minutes);
  if (minutes < 1 || minutes > ACTIVITY_MAX_MINUTES) return null;
  const out: Activity = { id: a.id, kind: a.kind, startedAt: a.startedAt, minutes };
  const note = typeof a.note === 'string' ? a.note.trim().slice(0, ACTIVITY_NOTE_MAX).trim() : '';
  if (note) out.note = note;
  if (typeof a.updatedAt === 'number') out.updatedAt = a.updatedAt;
  return out;
}

/** Rensede aktiviteter, nyeste først. Mangler i gamle data = ingen. */
export function cleanActivities(v: unknown): Activity[] {
  if (!Array.isArray(v)) return [];
  const seen = new Set<string>();
  const out: Activity[] = [];
  for (const x of v) {
    const a = cleanActivity(x);
    if (a && !seen.has(a.id)) {
      seen.add(a.id);
      out.push(a);
    }
  }
  return sortActivities(out);
}

export function sortActivities(list: Activity[]): Activity[] {
  return [...list].sort((a, b) => b.startedAt - a.startedAt);
}

/** Starttidspunkter for de aktiviteter, der tæller med i ugemål og stime – kun når indstillingen er slået til */
export function countedActivityTimes(state: Pick<AppState, 'activities' | 'activitiesCount'>): number[] {
  return state.activitiesCount ? (state.activities ?? []).map((a) => a.startedAt) : [];
}

/** Antal aktiviteter og minutter i de seneste `days` dage (#807) – til "Andre aktiviteter" i Profil */
export function recentActivities(state: Pick<AppState, 'activities'>, now: number, days = 28): { count: number; minutes: number } {
  const from = now - days * 24 * 60 * 60 * 1000;
  let count = 0;
  let minutes = 0;
  for (const a of state.activities ?? []) {
    if (a.startedAt < from || a.startedAt > now) continue;
    count++;
    minutes += a.minutes;
  }
  return { count, minutes };
}

/** "3 aktiviteter · 2 t 15 min de seneste 4 uger" */
export function recentActivitiesLine(r: { count: number; minutes: number }): string {
  if (!r.count) return 'Ingen aktiviteter de seneste 4 uger';
  const h = Math.floor(r.minutes / 60);
  const m = r.minutes % 60;
  const time = h ? (m ? `${h} t ${m} min` : `${h} t`) : `${m} min`;
  return `${r.count} ${r.count === 1 ? 'aktivitet' : 'aktiviteter'} · ${time} de seneste 4 uger`;
}

/** "🏃 Løb · 30 min" */
export function activityLine(a: Pick<Activity, 'kind' | 'minutes'>): string {
  const info = ACTIVITY_INFO[a.kind];
  return `${info.icon} ${info.name} · ${a.minutes} min`;
}

/** Hurtigvalg for minutter i "Anden aktivitet" (#805) */
export const ACTIVITY_QUICK_MINUTES = [20, 30, 45, 60];

/**
 * Starttidspunkt for en aktivitet ud fra dato-feltet (#805): i dag = nu,
 * en anden dag = kl. 12 den dag (så den lander på den rigtige dag i kalenderen). Null hvis datoen er ugyldig.
 */
export function activityStartFromDate(date: string, now: number): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  if (d.getMonth() !== Number(m[2]) - 1) return null;
  const n = new Date(now);
  if (d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth() && d.getDate() === n.getDate()) return now;
  d.setHours(12);
  return d.getTime();
}

/** Minut-feltet som et gyldigt antal hele minutter (1–1440), ellers null – "Gem" er slået fra uden */
export function parseActivityMinutes(v: string): number | null {
  const n = Number(v.trim().replace(',', '.'));
  if (!v.trim() || !Number.isFinite(n)) return null;
  const m = Math.round(n);
  return m >= 1 && m <= ACTIVITY_MAX_MINUTES ? m : null;
}

/** Aktiviteter pr. dag i en måned (dag → aktiviteter, ældste først) til Historik-kalenderen (#806) */
export function activityDays(state: Pick<AppState, 'activities'>, year: number, month: number): Record<number, Activity[]> {
  const out: Record<number, Activity[]> = {};
  for (const a of [...(state.activities ?? [])].sort((x, y) => x.startedAt - y.startedAt)) {
    const d = new Date(a.startedAt);
    if (d.getFullYear() !== year || d.getMonth() !== month) continue;
    (out[d.getDate()] ??= []).push(a);
  }
  return out;
}

export type TimelineItem<W> = { kind: 'workout'; at: number; workout: W } | { kind: 'activity'; at: number; activity: Activity };

/** Træninger og aktiviteter flettet sammen, nyeste først, til listen i Historik (#806) */
export function historyTimeline<W extends { startedAt: number }>(workouts: W[], activities: Activity[]): TimelineItem<W>[] {
  const items: TimelineItem<W>[] = [
    ...workouts.map((w) => ({ kind: 'workout' as const, at: w.startedAt, workout: w })),
    ...activities.map((a) => ({ kind: 'activity' as const, at: a.startedAt, activity: a })),
  ];
  // Stabil sortering: ved samme tidspunkt bevares rækkefølgen (træninger før aktiviteter)
  return items.map((x, i) => [x, i] as const).sort((a, b) => b[0].at - a[0].at || a[1] - b[1]).map(([x]) => x);
}
