import { describe, expect, it } from 'vitest';
import { sharedTemplatePreview, sharedTemplateSummary, initialState, parseSharedTemplate, reducer, shareCodeFromHash, sharedTemplateLink, sharedTemplateSize, templateShareCode, freeTemplateName } from './logic';
import type { AppState, Template } from './types';

const NOW = new Date('2026-12-06T10:00:00').getTime();

function sender(): AppState {
  const s = initialState();
  const push: Template = {
    id: 'tpl-mypush',
    name: 'Min push',
    exercises: [
      { exerciseId: 'bench', sets: 4, repMin: 5, repMax: 8, tempo: '3-1-1-0', variation: 'Pause' },
      { exerciseId: 'incline-db', sets: 3, supersetId: 'ss1' },
      { exerciseId: 'own-press', sets: 3, supersetId: 'ss1', repMin: 10, repMax: 15 },
      { exerciseId: 'dips', sets: 2, backOff: true },
    ],
  };
  return {
    ...s,
    exercises: [...s.exercises, { id: 'own-press', name: 'Landmine press', muscle: 'Skuldre', equipment: 'Stang', custom: true, restSeconds: 90 }],
    templates: [...s.templates, push],
  };
}

function addFromCode(state: AppState, code: string, id = 'new-tpl'): AppState {
  const shared = parseSharedTemplate(code);
  expect(shared).not.toBeNull();
  return reducer(state, { type: 'ADD_SHARED_TEMPLATE', shared: shared!, now: NOW, id });
}

describe('Share a template (#798)', () => {
  it('survives a round trip with the same exercises, sets and superset', () => {
    const code = templateShareCode(sender(), 'tpl-mypush')!;
    expect(code).toMatch(/^[A-Za-z0-9_-]+$/);
    const receiver = initialState();
    const next = addFromCode(receiver, code);
    const tpl = next.templates.find((t) => t.id === 'new-tpl')!;
    expect(tpl.name).toBe('Min push');
    const own = next.exercises.find((e) => e.name === 'Landmine press')!;
    expect(own).toMatchObject({ custom: true, muscle: 'Skuldre', equipment: 'Stang', restSeconds: 90 });
    expect(tpl.exercises.map((e) => [e.exerciseId, e.sets])).toEqual([
      ['bench', 4],
      ['incline-db', 3],
      [own.id, 3],
      ['dips', 2],
    ]);
    expect(tpl.exercises[0]).toMatchObject({ repMin: 5, repMax: 8, tempo: '3-1-1-0', variation: 'Pause' });
    expect(tpl.exercises[1].supersetId).toBeTruthy();
    expect(tpl.exercises[1].supersetId).toBe(tpl.exercises[2].supersetId);
    expect(tpl.exercises[1].supersetId).not.toBe('ss1');
    expect(tpl.exercises[2]).toMatchObject({ repMin: 10, repMax: 15 });
    expect(tpl.exercises[3].backOff).toBe(true);
    expect(tpl.exercises[3].supersetId).toBeUndefined();
  });

  it('reuses an own exercise with the same name and creates a missing one', () => {
    const code = templateShareCode(sender(), 'tpl-mypush')!;
    const base = initialState();
    const receiver: AppState = { ...base, exercises: [...base.exercises, { id: 'mine', name: 'landmine Press', muscle: 'Skuldre', equipment: 'Stang', custom: true }] };
    const next = addFromCode(receiver, code);
    expect(next.exercises.length).toBe(receiver.exercises.length);
    expect(next.templates.find((t) => t.id === 'new-tpl')!.exercises[2].exerciseId).toBe('mine');

    const fresh = addFromCode(initialState(), code);
    expect(fresh.exercises.length).toBe(initialState().exercises.length + 1);
  });

  it('gives a free name when the template name is taken', () => {
    const s = sender();
    const code = templateShareCode(s, 'tpl-mypush')!;
    const once = addFromCode(s, code, 'a');
    const twice = addFromCode(once, code, 'b');
    expect(once.templates.find((t) => t.id === 'a')!.name).toBe('Min push (2)');
    expect(twice.templates.find((t) => t.id === 'b')!.name).toBe('Min push (3)');
    expect(freeTemplateName([{ name: 'Ben' }], 'Ryg')).toBe('Ryg');
  });

  it('gives null for broken, empty and newer-version codes', () => {
    const enc = (o: unknown) => btoa(JSON.stringify(o)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    for (const bad of ['', '   ', '!!!', 'abc', 'x'.repeat(7000), enc({ v: 2, n: 'Push', e: [{ x: 'bench', s: 3 }] }), enc({ v: 1, n: '', e: [{ x: 'bench', s: 3 }] }), enc({ v: 1, n: 'Push', e: [] }), enc({ v: 1, n: 'Push', e: [{ x: 'bench', s: 0 }] }), enc({ v: 1, n: 'Push', e: [{ x: 3, s: 3 }] }), enc([1, 2]), enc('hej')]) {
      expect(parseSharedTemplate(bad)).toBeNull();
    }
    expect(parseSharedTemplate(undefined)).toBeNull();
    expect(parseSharedTemplate(enc({ v: 1, n: 'Push', e: [{ x: 'bench', s: 3 }] }))).toEqual({ name: 'Push', lines: [{ exerciseId: 'bench', sets: 3 }] });
  });

  it('skips unknown built-in exercises and adds nothing when none are left', () => {
    const shared = { name: 'Ukendt', lines: [{ exerciseId: 'from-the-future', sets: 3 }] };
    const s = initialState();
    expect(reducer(s, { type: 'ADD_SHARED_TEMPLATE', shared, now: NOW })).toBe(s);
  });

  it('keeps the code for a typical 6-exercise template under 1000 characters', () => {
    const s = initialState();
    const ids = s.exercises.slice(0, 6).map((e) => e.id);
    const tpl: Template = { id: 't6', name: 'Overkrop – tung dag', exercises: ids.map((exerciseId) => ({ exerciseId, sets: 4, repMin: 8, repMax: 12 })) };
    const code = templateShareCode({ ...s, templates: [tpl] }, 't6')!;
    expect(code.length).toBeLessThan(1000);
    expect(sharedTemplateSize(parseSharedTemplate(code)!)).toEqual({ exercises: 6, sets: 24 });
  });

  it('builds a link that works on staging and reads the code back from the hash', () => {
    expect(sharedTemplateLink('https://x.github.io/workout-tracker/staging/#old', 'abc')).toBe('https://x.github.io/workout-tracker/staging/#del=abc');
    expect(shareCodeFromHash('#del=abc')).toBe('abc');
    expect(shareCodeFromHash('#noget')).toBeNull();
    expect(templateShareCode(sender(), 'missing')).toBeNull();
  });

  it('summarises and previews a shared template (#799)', () => {
    const shared = parseSharedTemplate(templateShareCode(sender(), 'tpl-mypush')!)!;
    expect(sharedTemplateSummary(shared.name, sharedTemplateSize(shared))).toBe('Min push – 4 øvelser, 12 sæt');
    expect(sharedTemplateSummary('Én', { exercises: 1, sets: 1 })).toBe('Én – 1 øvelse, 1 sæt');
    expect(sharedTemplatePreview(initialState(), shared)).toEqual([
      { name: 'Bænkpres', sets: 4, isNew: false },
      { name: 'Skrå bænkpres', sets: 3, isNew: false },
      { name: 'Landmine press', sets: 3, isNew: true },
      { name: 'Dips', sets: 2, isNew: false },
    ]);
  });
});
