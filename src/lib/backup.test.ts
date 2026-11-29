import { describe, expect, it } from 'vitest';
import { backupReminder, backupReminderText, lastBackupText, initialState, loadState, reducer, restoredState } from './logic';
import type { AppState, Workout } from './types';

const DAY = 86_400_000;
const NOW = new Date(2026, 10, 29, 12).getTime();

function withWorkouts(n: number, firstDaysAgo: number): AppState {
  const history = Array.from({ length: n }, (_, i) => ({
    id: `w${i}`,
    name: 'Træning',
    startedAt: NOW - (firstDaysAgo - i) * DAY,
    finishedAt: NOW - (firstDaysAgo - i) * DAY + 3600_000,
    exercises: [],
  })) as unknown as Workout[];
  return { ...initialState(), history };
}

describe('backup-påmindelse (#403)', () => {
  it('ingen påmindelse uden træninger eller når man er logget ind', () => {
    expect(backupReminder(initialState(), NOW, false)).toBeNull();
    expect(backupReminder(withWorkouts(5, 60), NOW, true)).toBeNull();
  });

  it('påminder med det rigtige antal træninger, når der aldrig er taget backup', () => {
    expect(backupReminder(withWorkouts(42, 90), NOW, false)).toEqual({ workouts: 42 });
  });

  it('en ny bruger får først en påmindelse, når den første træning er 7 dage gammel', () => {
    expect(backupReminder(withWorkouts(2, 6), NOW, false)).toBeNull();
    expect(backupReminder(withWorkouts(2, 7), NOW, false)).toEqual({ workouts: 2 });
  });

  it('BACKUP_TAKEN skjuler den i 30 dage', () => {
    const s = reducer(withWorkouts(3, 60), { type: 'BACKUP_TAKEN', now: NOW });
    expect(s.lastBackupAt).toBe(NOW);
    expect(backupReminder(s, NOW + 29 * DAY, false)).toBeNull();
    expect(backupReminder(s, NOW + 30 * DAY, false)).toEqual({ workouts: 3 });
  });

  it('SNOOZE_BACKUP skjuler den i præcis 7 dage, og en backup nulstiller udsættelsen', () => {
    const s = reducer(withWorkouts(3, 60), { type: 'SNOOZE_BACKUP', now: NOW });
    expect(s.backupSnoozeUntil).toBe(NOW + 7 * DAY);
    expect(backupReminder(s, NOW + 7 * DAY - 1, false)).toBeNull();
    expect(backupReminder(s, NOW + 7 * DAY, false)).toEqual({ workouts: 3 });
    expect(reducer(s, { type: 'BACKUP_TAKEN', now: NOW }).backupSnoozeUntil).toBeNull();
  });

  it('gendannet backup tæller som frisk backup, og "Slet alle data" nulstiller', () => {
    const r = restoredState({ ...withWorkouts(3, 60), backupSnoozeUntil: NOW + DAY }, NOW);
    expect(r.lastBackupAt).toBe(NOW);
    expect(r.backupSnoozeUntil).toBeNull();
    expect(r.active).toBeNull();
    expect(backupReminder(r, NOW + DAY, false)).toBeNull();
    const cleared = reducer(r, { type: 'IMPORT_STATE', state: initialState() });
    expect(cleared.lastBackupAt).toBeNull();
    expect(cleared.backupSnoozeUntil).toBeNull();
  });

  it('gamle data uden de nye felter kan stadig læses', () => {
    const old = JSON.parse(JSON.stringify(withWorkouts(4, 40)));
    delete old.lastBackupAt;
    delete old.backupSnoozeUntil;
    const s = loadState(JSON.stringify(old));
    expect(s.history).toHaveLength(4);
    expect(s.lastBackupAt).toBeNull();
    expect(s.backupSnoozeUntil).toBeNull();
    expect(loadState(JSON.stringify({ ...old, lastBackupAt: 'i går' })).lastBackupAt).toBeNull();
    const saved = reducer(s, { type: 'BACKUP_TAKEN', now: NOW });
    expect(loadState(JSON.stringify(saved)).lastBackupAt).toBe(NOW);
  });

  it('teksten i Profil: "Ingen backup endnu" eller datoen for den sidste (#404)', () => {
    expect(lastBackupText(initialState(), NOW)).toBe('Ingen backup endnu');
    const s = reducer(initialState(), { type: 'BACKUP_TAKEN', now: new Date(2026, 10, 3, 9).getTime() });
    expect(lastBackupText(s, NOW)).toBe('Sidste backup: 3. nov.');
    expect(lastBackupText(s, new Date(2027, 0, 5).getTime())).toBe('Sidste backup: 3. nov. 2026');
  });

  it('overskriften på startskærmens kort tæller træningerne (#405)', () => {
    expect(backupReminderText(42)).toBe('Dine 42 træninger findes kun på denne telefon');
    expect(backupReminderText(1)).toBe('Din 1 træning findes kun på denne telefon');
  });
});
