import { describe, expect, it } from 'vitest';
import { ARCHIVE_FOLDER, groupTemplates, initialState, isFolderCollapsed, loadState, mergeStates, onlyDeviceChange, reducer, syncPayload, trackedReducer } from './logic';
import type { AppState, Template } from './types';

const tpl = (id: string, extra: Partial<Template> = {}): Template => ({ id, name: id.toUpperCase(), exercises: [], ...extra });
const base = (): AppState => ({ ...initialState(), templates: [tpl('a'), tpl('b'), tpl('c'), tpl('d')], templateFolders: [] });
const names = (s: AppState) => groupTemplates(s).map((g) => [g.folder, g.templates.map((t) => t.id)]);

describe('template folders (#517)', () => {
  it('groups templates without a folder first, then folders in order, "Arkiv" last', () => {
    let s = base();
    s = reducer(s, { type: 'MOVE_TEMPLATE_TO_FOLDER', templateId: 'b', folder: 'Program B' });
    s = reducer(s, { type: 'MOVE_TEMPLATE_TO_FOLDER', templateId: 'a', folder: 'Program A' });
    s = reducer(s, { type: 'ARCHIVE_TEMPLATE', templateId: 'c', archived: true });
    expect(s.templateFolders).toEqual(['Program B', 'Program A']);
    expect(names(s)).toEqual([
      [null, ['d']],
      ['Program B', ['b']],
      ['Program A', ['a']],
      [ARCHIVE_FOLDER, ['c']],
    ]);
  });

  it('moves a template into and out of a folder, and ignores "Arkiv" or empty names', () => {
    let s = reducer(base(), { type: 'MOVE_TEMPLATE_TO_FOLDER', templateId: 'a', folder: '  Ben  ' });
    expect(s.templates[0].folder).toBe('Ben');
    expect(reducer(s, { type: 'MOVE_TEMPLATE_TO_FOLDER', templateId: 'b', folder: 'arkiv' })).toBe(s);
    expect(reducer(s, { type: 'MOVE_TEMPLATE_TO_FOLDER', templateId: 'b', folder: '   ' })).toBe(s);
    s = reducer(s, { type: 'MOVE_TEMPLATE_TO_FOLDER', templateId: 'a', folder: null });
    expect(s.templates[0].folder).toBeUndefined();
    expect(names(s)[0]).toEqual([null, ['b', 'c', 'd', 'a']]);
    // The folder stays, now empty
    expect(names(s)[1]).toEqual(['Ben', []]);
  });

  it('adds, renames and deletes a folder – its templates are kept', () => {
    let s = reducer(base(), { type: 'ADD_TEMPLATE_FOLDER', name: 'Ben' });
    expect(reducer(s, { type: 'ADD_TEMPLATE_FOLDER', name: 'Ben' })).toBe(s);
    s = reducer(s, { type: 'MOVE_TEMPLATE_TO_FOLDER', templateId: 'a', folder: 'Ben' });
    s = reducer(s, { type: 'MOVE_TEMPLATE_TO_FOLDER', templateId: 'b', folder: 'Ryg' });
    // Not to an existing name
    expect(reducer(s, { type: 'RENAME_TEMPLATE_FOLDER', from: 'Ben', to: 'Ryg' })).toBe(s);
    s = reducer(s, { type: 'RENAME_TEMPLATE_FOLDER', from: 'Ben', to: 'Underkrop' });
    expect(s.templateFolders).toEqual(['Underkrop', 'Ryg']);
    expect(s.templates.find((t) => t.id === 'a')!.folder).toBe('Underkrop');
    s = reducer(s, { type: 'DELETE_TEMPLATE_FOLDER', name: 'Underkrop' });
    expect(s.templateFolders).toEqual(['Ryg']);
    expect(s.templates).toHaveLength(4);
    expect(s.templates.find((t) => t.id === 'a')!.folder).toBeUndefined();
    expect(names(s)[0]).toEqual([null, ['c', 'd', 'a']]);
  });

  it('archives and brings back a template to its folder', () => {
    let s = reducer(base(), { type: 'MOVE_TEMPLATE_TO_FOLDER', templateId: 'a', folder: 'Ben' });
    s = reducer(s, { type: 'ARCHIVE_TEMPLATE', templateId: 'a', archived: true });
    expect(names(s).at(-1)).toEqual([ARCHIVE_FOLDER, ['a']]);
    expect(names(s).find((g) => g[0] === 'Ben')).toEqual(['Ben', []]);
    expect(reducer(s, { type: 'ARCHIVE_TEMPLATE', templateId: 'a', archived: true })).toBe(s);
    s = reducer(s, { type: 'ARCHIVE_TEMPLATE', templateId: 'a', archived: false });
    expect(s.templates[0].archived).toBeUndefined();
    expect(names(s)).toEqual([
      [null, ['b', 'c', 'd']],
      ['Ben', ['a']],
    ]);
  });

  it('moves templates and folders up and down, "Arkiv" stays last', () => {
    let s = reducer(base(), { type: 'MOVE_TEMPLATE', templateId: 'c', dir: -1 });
    expect(names(s)[0]).toEqual([null, ['a', 'c', 'b', 'd']]);
    s = reducer(s, { type: 'MOVE_TEMPLATE', templateId: 'c', dir: -1 });
    expect(names(s)[0]).toEqual([null, ['c', 'a', 'b', 'd']]);
    expect(reducer(s, { type: 'MOVE_TEMPLATE', templateId: 'c', dir: -1 })).toBe(s);
    expect(reducer(s, { type: 'MOVE_TEMPLATE', templateId: 'd', dir: 1 })).toBe(s);

    s = reducer(s, { type: 'ADD_TEMPLATE_FOLDER', name: 'X' });
    s = reducer(s, { type: 'ADD_TEMPLATE_FOLDER', name: 'Y' });
    s = reducer(s, { type: 'ARCHIVE_TEMPLATE', templateId: 'd', archived: true });
    s = reducer(s, { type: 'MOVE_TEMPLATE_FOLDER', name: 'Y', dir: -1 });
    expect(groupTemplates(s).map((g) => g.folder)).toEqual([null, 'Y', 'X', ARCHIVE_FOLDER]);
    expect(reducer(s, { type: 'MOVE_TEMPLATE_FOLDER', name: 'X', dir: 1 })).toBe(s);
    expect(reducer(s, { type: 'MOVE_TEMPLATE_FOLDER', name: ARCHIVE_FOLDER, dir: -1 })).toBe(s);
  });

  it('changing folder or order bumps updatedAt, and the folder list syncs as a setting', () => {
    const s0 = base();
    const s1 = trackedReducer(s0, { type: 'MOVE_TEMPLATE_TO_FOLDER', templateId: 'a', folder: 'Ben', at: 1000 });
    expect(s1.templates[0].updatedAt).toBe(1000);
    expect(s1.settingsAt).toBe(1000);
    const s2 = trackedReducer(s1, { type: 'MOVE_TEMPLATE', templateId: 'c', dir: -1, at: 2000 });
    expect(s2.templates.find((t) => t.id === 'c')!.updatedAt).toBe(2000);
    // Another device gets the folder and the template's place
    const merged = mergeStates(s0, s2);
    expect(merged.templateFolders).toEqual(['Ben']);
    expect(names(merged)).toEqual(names(s2));
  });

  it('old saved data without folders loads unchanged, with every template ungrouped', () => {
    const old = { ...initialState(), templates: [tpl('a'), tpl('b')] } as Partial<AppState>;
    delete old.templateFolders;
    const s = loadState(JSON.stringify(old));
    expect(s.templates).toEqual(old.templates);
    expect(s.templateFolders).toEqual([]);
    expect(names(s)).toEqual([[null, ['a', 'b']]]);
  });

  it('cleans broken folder data when loading', () => {
    const raw = {
      ...initialState(),
      templates: [tpl('a', { folder: '  Ben ' }), tpl('b', { folder: 7 as unknown as string, position: 'x' as unknown as number }), tpl('c', { archived: true })],
      templateFolders: ['Ryg', 'Ryg', '', 'Arkiv', 3],
    };
    const s = loadState(JSON.stringify(raw));
    expect(s.templateFolders).toEqual(['Ryg', 'Ben']);
    expect(s.templates[0].folder).toBe('Ben');
    expect(s.templates[1]).toEqual(tpl('b'));
    expect(names(s)).toEqual([
      [null, ['b']],
      ['Ryg', []],
      ['Ben', ['a']],
      [ARCHIVE_FOLDER, ['c']],
    ]);
  });
});

describe('collapsed folders on the start screen (#518)', () => {
  it('only "Arkiv" is collapsed by default, and toggling opens and closes a folder', () => {
    let s = reducer(base(), { type: 'MOVE_TEMPLATE_TO_FOLDER', templateId: 'a', folder: 'Hjemme' });
    expect(isFolderCollapsed(s, ARCHIVE_FOLDER)).toBe(true);
    expect(isFolderCollapsed(s, 'Hjemme')).toBe(false);
    s = reducer(s, { type: 'TOGGLE_TEMPLATE_FOLDER', name: 'Hjemme' });
    expect(isFolderCollapsed(s, 'Hjemme')).toBe(true);
    expect(isFolderCollapsed(s, ARCHIVE_FOLDER)).toBe(true);
    s = reducer(s, { type: 'TOGGLE_TEMPLATE_FOLDER', name: ARCHIVE_FOLDER });
    s = reducer(s, { type: 'TOGGLE_TEMPLATE_FOLDER', name: 'Hjemme' });
    expect(isFolderCollapsed(s, ARCHIVE_FOLDER)).toBe(false);
    expect(isFolderCollapsed(s, 'Hjemme')).toBe(false);
  });

  it('a renamed folder stays collapsed, and a deleted folder is forgotten', () => {
    let s = reducer(base(), { type: 'MOVE_TEMPLATE_TO_FOLDER', templateId: 'a', folder: 'Ben' });
    s = reducer(s, { type: 'TOGGLE_TEMPLATE_FOLDER', name: 'Ben' });
    s = reducer(s, { type: 'RENAME_TEMPLATE_FOLDER', from: 'Ben', to: 'Underkrop' });
    expect(isFolderCollapsed(s, 'Underkrop')).toBe(true);
    s = reducer(s, { type: 'DELETE_TEMPLATE_FOLDER', name: 'Underkrop' });
    expect(s.collapsedFolders).toEqual([ARCHIVE_FOLDER]);
  });

  it('survives a reload, old data keeps "Arkiv" collapsed, and it never syncs to other devices', () => {
    const s0 = base();
    const s = reducer(s0, { type: 'TOGGLE_TEMPLATE_FOLDER', name: ARCHIVE_FOLDER });
    expect(isFolderCollapsed(loadState(JSON.stringify(s)), ARCHIVE_FOLDER)).toBe(false);
    const old = { ...initialState() } as Partial<AppState>;
    delete old.collapsedFolders;
    expect(isFolderCollapsed(loadState(JSON.stringify(old)), ARCHIVE_FOLDER)).toBe(true);
    expect(loadState(JSON.stringify({ ...old, collapsedFolders: ['Ben', 'Ben', 4] })).collapsedFolders).toEqual(['Ben']);
    expect('collapsedFolders' in syncPayload(s)).toBe(false);
    expect(onlyDeviceChange(s0, s)).toBe(true);
  });
});
