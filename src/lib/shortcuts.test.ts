import { describe, expect, it } from 'vitest';
import { initialState, parseStartAction, reducer, resolveStartAction } from './logic';
import type { AppState, Workout } from './types';

const NOW = new Date(2026, 11, 5, 17, 0).getTime();

function withProgram(): AppState {
  const s = initialState();
  const ids = s.templates.slice(0, 2).map((t) => t.id);
  return reducer(s, { type: 'SET_PROGRAM', templateIds: ids });
}

const running: Workout = { id: 'w1', name: 'Push', startedAt: NOW - 600_000, exercises: [{ id: 'e1', exerciseId: 'bench', sets: [] }] };

describe('home screen shortcuts (#532)', () => {
  it('reads the action from the address and ignores unknown values', () => {
    expect(parseStartAction('?action=start-empty')).toBe('start-empty');
    expect(parseStartAction('?foo=1&action=start-next')).toBe('start-next');
    expect(parseStartAction('action=log-weight')).toBe('log-weight');
    expect(parseStartAction('?action=delete-all')).toBeNull();
    expect(parseStartAction('')).toBeNull();
    expect(parseStartAction('?other=1')).toBeNull();
  });

  it('start-empty starts an empty workout', () => {
    const s = reducer(initialState(), { type: 'RUN_START_ACTION', action: 'start-empty', now: NOW });
    expect(s.active).not.toBeNull();
    expect(s.active?.exercises).toEqual([]);
    expect(s.active?.templateId).toBeUndefined();
    expect(s.active?.startedAt).toBe(NOW);
  });

  it('start-next starts the next template in the program, or an empty workout without a program', () => {
    const p = withProgram();
    expect(p.templates.length).toBeGreaterThan(0);
    const s = reducer(p, { type: 'RUN_START_ACTION', action: 'start-next', now: NOW });
    expect(s.active?.templateId).toBe(p.program[0]);
    expect(s.active?.exercises.length).toBeGreaterThan(0);

    const none = reducer({ ...initialState(), program: [] }, { type: 'RUN_START_ACTION', action: 'start-next', now: NOW });
    expect(none.active?.exercises).toEqual([]);
    expect(none.active?.templateId).toBeUndefined();
  });

  it('keeps a running workout unchanged for every action and just opens it', () => {
    const s: AppState = { ...withProgram(), active: running };
    for (const action of ['start-empty', 'start-next', 'log-weight'] as const) {
      expect(resolveStartAction(s, action)).toEqual({ kind: 'open-active' });
      expect(reducer(s, { type: 'RUN_START_ACTION', action, now: NOW })).toBe(s);
    }
  });

  it('cannot start two workouts when the page is opened twice', () => {
    const once = reducer(initialState(), { type: 'RUN_START_ACTION', action: 'start-empty', now: NOW });
    const twice = reducer(once, { type: 'RUN_START_ACTION', action: 'start-empty', now: NOW + 1000 });
    expect(twice).toBe(once);
  });

  it('log-weight opens the body weight entry without changing data', () => {
    const s = initialState();
    expect(resolveStartAction(s, 'log-weight')).toEqual({ kind: 'log-weight' });
    expect(reducer(s, { type: 'RUN_START_ACTION', action: 'log-weight', now: NOW })).toBe(s);
  });

  it('does nothing for an unknown or missing action', () => {
    const s = initialState();
    expect(resolveStartAction(s, null)).toBeNull();
    expect(reducer(s, { type: 'RUN_START_ACTION', action: parseStartAction('?action=nope'), now: NOW })).toBe(s);
    expect(reducer(s, { type: 'RUN_START_ACTION', action: null, now: NOW })).toBe(s);
  });
});

describe('home screen shortcuts in the manifest (#533)', () => {
  it('has "Start tom træning", "Næste i programmet" and "Log kropsvægt" with relative URLs (#534)', async () => {
    const { readFileSync } = await import('node:fs');
    const manifest = JSON.parse(readFileSync(new URL('../../public/manifest.webmanifest', import.meta.url), 'utf8')) as {
      shortcuts: { name: string; url: string; icons: { src: string }[] }[];
    };
    const byName = Object.fromEntries(manifest.shortcuts.map((s) => [s.name, s]));
    expect(byName['Start tom træning'].url).toBe('./?action=start-empty');
    expect(byName['Næste i programmet'].url).toBe('./?action=start-next');
    expect(byName['Log kropsvægt'].url).toBe('./?action=log-weight');
    for (const s of manifest.shortcuts) {
      expect(s.url.startsWith('./')).toBe(true);
      expect(parseStartAction(s.url.slice(s.url.indexOf('?')))).not.toBeNull();
      expect(s.icons[0].src).not.toMatch(/^\//);
    }
  });
});
