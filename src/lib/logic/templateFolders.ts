// Template folders (#517): folders, an "Arkiv" folder that is always last, and the order on the start screen.

import type { AppState, Template } from '../types';

/** The special folder for archived templates – always shown last */
export const ARCHIVE_FOLDER = 'Arkiv';
/** Longest folder name */
export const MAX_FOLDER_NAME = 40;

/** A usable folder name (trimmed), or null for an empty name or "Arkiv" */
export function folderName(name: unknown): string | null {
  if (typeof name !== 'string') return null;
  const n = name.trim().replace(/\s+/g, ' ').slice(0, MAX_FOLDER_NAME);
  if (!n || n.toLocaleLowerCase('da') === ARCHIVE_FOLDER.toLocaleLowerCase('da')) return null;
  return n;
}

/** Cleans a saved template's folder fields; old templates (before #517) have none and come back unchanged. */
export function cleanTemplateFolder(t: Template): Template {
  const folder = t.folder === undefined ? undefined : folderName(t.folder);
  const archived = t.archived === undefined || t.archived === true;
  const position = t.position === undefined || (typeof t.position === 'number' && Number.isFinite(t.position));
  if ((t.folder === undefined || folder === t.folder) && archived && position) return t;
  const { folder: _f, archived: _a, position: _p, ...rest } = t;
  return {
    ...rest,
    ...(folder ? { folder } : {}),
    ...(t.archived === true ? { archived: true as const } : {}),
    ...(typeof t.position === 'number' && Number.isFinite(t.position) ? { position: t.position } : {}),
  };
}

/** Cleans the saved folder list: unique names, and every folder a template uses is in it. Old data → []. */
export function cleanTemplateFolders(v: unknown, templates: Template[]): string[] {
  const out: string[] = [];
  const add = (n: unknown) => {
    const f = folderName(n);
    if (f && !out.includes(f)) out.push(f);
  };
  if (Array.isArray(v)) v.forEach(add);
  templates.forEach((t) => t.folder !== undefined && add(t.folder));
  return out;
}

/** The group a template is shown in: null = no folder, a folder name, or "Arkiv" */
export function templateGroup(t: Template): string | null {
  if (t.archived) return ARCHIVE_FOLDER;
  return t.folder ?? null;
}

export interface TemplateGroup {
  /** null = templates without a folder (shown first, without a heading) */
  folder: string | null;
  templates: Template[];
}

/** The templates of one group in their saved order */
function inGroup(templates: Template[], group: string | null): Template[] {
  return templates
    .map((t, i) => ({ t, i }))
    .filter(({ t }) => templateGroup(t) === group)
    .sort((a, b) => (a.t.position ?? a.i) - (b.t.position ?? b.i) || a.i - b.i)
    .map(({ t }) => t);
}

/**
 * Templates grouped for the start screen: those without a folder first, then the folders in their saved order
 * (empty folders too), and "Arkiv" always last (only when it holds something).
 */
export function groupTemplates(state: Pick<AppState, 'templates'> & Partial<Pick<AppState, 'templateFolders'>>): TemplateGroup[] {
  const folders = cleanTemplateFolders(state.templateFolders, state.templates);
  const groups: TemplateGroup[] = [{ folder: null, templates: inGroup(state.templates, null) }];
  for (const f of folders) groups.push({ folder: f, templates: inGroup(state.templates, f) });
  const archive = inGroup(state.templates, ARCHIVE_FOLDER);
  if (archive.length) groups.push({ folder: ARCHIVE_FOLDER, templates: archive });
  return groups;
}

/** Gives the templates of a group positions 0..n-1 in the given order (only changed ones get a new object). */
function withPositions(templates: Template[], ordered: Template[]): Template[] {
  const pos = new Map(ordered.map((t, i) => [t.id, i]));
  return templates.map((t) => (pos.has(t.id) && t.position !== pos.get(t.id) ? { ...t, position: pos.get(t.id)! } : t));
}

/** Replaces `tpl` with `next` and puts `next` last in its group (the group's positions become 0..n-1). */
function putLast(templates: Template[], tpl: Template, next: Template): Template[] {
  const replaced = templates.map((t) => (t === tpl ? next : t));
  const ordered = [...inGroup(replaced, templateGroup(next)).filter((t) => t !== next), next];
  return withPositions(replaced, ordered);
}

/** Adds a new, empty folder at the end */
export function addTemplateFolder(state: AppState, name: string): AppState {
  const f = folderName(name);
  const folders = cleanTemplateFolders(state.templateFolders, state.templates);
  if (!f || folders.includes(f)) return state;
  return { ...state, templateFolders: [...folders, f] };
}

/** Moves a template into a folder (a new name creates the folder) or out of it (null). Takes it out of "Arkiv". */
export function moveTemplateToFolder(state: AppState, templateId: string, folder: string | null): AppState {
  const tpl = state.templates.find((t) => t.id === templateId);
  if (!tpl) return state;
  const f = folder === null ? null : folderName(folder);
  if (folder !== null && !f) return state;
  if (!tpl.archived && (tpl.folder ?? null) === f) return state;
  const folders = cleanTemplateFolders(state.templateFolders, state.templates);
  const { folder: _f, archived: _a, ...rest } = tpl;
  const next: Template = { ...rest, ...(f ? { folder: f } : {}) };
  return {
    ...state,
    templates: putLast(state.templates, tpl, next),
    templateFolders: f && !folders.includes(f) ? [...folders, f] : folders,
  };
}

/** Renames a folder; its templates follow. Not to an existing folder's name. */
export function renameTemplateFolder(state: AppState, from: string, to: string): AppState {
  const folders = cleanTemplateFolders(state.templateFolders, state.templates);
  const t = folderName(to);
  if (!folders.includes(from) || !t || t === from || folders.includes(t)) return state;
  return {
    ...state,
    templateFolders: folders.map((f) => (f === from ? t : f)),
    templates: state.templates.map((x) => (x.folder === from ? { ...x, folder: t } : x)),
    ...(state.collapsedFolders ? { collapsedFolders: state.collapsedFolders.map((f) => (f === from ? t : f)) } : {}),
  };
}

/** Deletes a folder. Its templates are never deleted – they go back to "no folder" (at the end). */
export function deleteTemplateFolder(state: AppState, name: string): AppState {
  const folders = cleanTemplateFolders(state.templateFolders, state.templates);
  if (!folders.includes(name)) return state;
  let templates = state.templates;
  for (const t of inGroup(state.templates, name)) {
    const { folder: _f, ...rest } = t;
    templates = putLast(templates, t, rest);
  }
  // An archived template stays in "Arkiv" and keeps its place there
  templates = templates.map((t) => {
    if (t.folder !== name) return t;
    const { folder: _f, ...rest } = t;
    return rest;
  });
  return {
    ...state,
    templateFolders: folders.filter((f) => f !== name),
    templates,
    ...(state.collapsedFolders ? { collapsedFolders: state.collapsedFolders.filter((f) => f !== name) } : {}),
  };
}

/** Archives a template (into "Arkiv", last) or brings it back to its folder (last there). */
export function archiveTemplate(state: AppState, templateId: string, archived: boolean): AppState {
  const tpl = state.templates.find((t) => t.id === templateId);
  if (!tpl || !!tpl.archived === archived) return state;
  const { archived: _a, ...rest } = tpl;
  const next: Template = archived ? { ...rest, archived: true } : rest;
  return { ...state, templates: putLast(state.templates, tpl, next) };
}

/** Moves a template one step up (-1) or down (+1) within its group */
export function moveTemplate(state: AppState, templateId: string, dir: -1 | 1): AppState {
  const tpl = state.templates.find((t) => t.id === templateId);
  if (!tpl) return state;
  const group = inGroup(state.templates, templateGroup(tpl));
  const i = group.indexOf(tpl);
  const j = i + dir;
  if (j < 0 || j >= group.length) return state;
  const ordered = [...group];
  [ordered[i], ordered[j]] = [ordered[j], ordered[i]];
  return { ...state, templates: withPositions(state.templates, ordered) };
}

/** Moves a folder one step up (-1) or down (+1). "Arkiv" can't move – it is always last. */
export function moveTemplateFolder(state: AppState, name: string, dir: -1 | 1): AppState {
  const folders = cleanTemplateFolders(state.templateFolders, state.templates);
  const i = folders.indexOf(name);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= folders.length) return state;
  const next = [...folders];
  [next[i], next[j]] = [next[j], next[i]];
  return { ...state, templateFolders: next };
}

/* ---------- Sammenfoldede mapper på startskærmen (#518) ---------- */

/** The collapsed folders. Old data (before #518) has none saved: then only "Arkiv" is collapsed. */
export function collapsedFolders(state: Pick<AppState, 'collapsedFolders'>): string[] {
  return state.collapsedFolders ?? [ARCHIVE_FOLDER];
}

/** Is this folder collapsed on the start screen? */
export function isFolderCollapsed(state: Pick<AppState, 'collapsedFolders'>, folder: string): boolean {
  return collapsedFolders(state).includes(folder);
}

/** Collapses or opens a folder on the start screen */
export function toggleTemplateFolder(state: AppState, folder: string): AppState {
  const list = collapsedFolders(state);
  return {
    ...state,
    collapsedFolders: list.includes(folder) ? list.filter((f) => f !== folder) : [...list, folder],
  };
}

/** Cleans the saved list of collapsed folders: unique strings, or undefined when nothing was saved (old data). */
export function cleanCollapsedFolders(v: unknown): string[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const out: string[] = [];
  for (const f of v) if (typeof f === 'string' && f && !out.includes(f)) out.push(f);
  return out;
}
