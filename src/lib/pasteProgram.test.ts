import { describe, expect, it } from 'vitest';
import { initialState, loadState, parseProgramDays, parseProgramLine, parseProgramText, programDayHeading, programDayName, programTemplateExercises, reducer } from './logic';

const NOW = new Date('2026-12-13T10:00:00').getTime();

describe('Paste a program (#691)', () => {
  const s = initialState();

  it('reads the example lines into exercise, sets and reps', () => {
    expect(parseProgramLine(s, 'Squat 3×5')).toMatchObject({ exerciseId: 'squat', sets: 3, repMin: 5, repMax: 5, text: 'Squat 3×5' });
    expect(parseProgramLine(s, 'Bænkpres 4x8-12')).toMatchObject({ exerciseId: 'bench', sets: 4, repMin: 8, repMax: 12 });
    const amrap = parseProgramLine(s, 'Pull-ups 3 x AMRAP')!;
    expect(amrap).toMatchObject({ exerciseId: 'pullup', sets: 3, amrap: true });
    expect(amrap.repMin).toBeUndefined();
    expect(parseProgramLine(s, 'Squat 3×5 100 kg')).toMatchObject({ exerciseId: 'squat', sets: 3, repMin: 5, repMax: 5 });
    expect(parseProgramLine(s, '- Roning: 3 sæt á 10')).toMatchObject({ exerciseId: 'row', name: 'Roning', sets: 3, repMin: 10, repMax: 10 });
  });

  it('accepts x, X, * and ×, numbering and English names and nicknames', () => {
    expect(parseProgramLine(s, '1. Deadlift 1X5')).toMatchObject({ exerciseId: 'deadlift', sets: 1, repMin: 5 });
    expect(parseProgramLine(s, '2) OHP 3*8')).toMatchObject({ exerciseId: 'ohp', sets: 3, repMin: 8 });
    expect(parseProgramLine(s, '• Lat pulldown 3 × 10–12')).toMatchObject({ exerciseId: 'lat-pulldown', repMin: 10, repMax: 12 });
    expect(parseProgramLine(s, 'RDL 3 sets of 8')).toMatchObject({ exerciseId: 'rdl', sets: 3, repMin: 8 });
    expect(parseProgramLine(s, 'Skulderpres 3x10')).toMatchObject({ exerciseId: 'ohp' });
  });

  it('gives null for unknown names but keeps the line', () => {
    expect(parseProgramLine(s, 'Ukendt øvelse 3x10')).toMatchObject({ exerciseId: null, name: 'Ukendt øvelse', sets: 3, repMin: 10, repMax: 10 });
  });

  it('skips empty and nonsense lines', () => {
    const lines = parseProgramText(s, 'Push dag\n\nSquat 3×5\nVarm godt op først!\n   \nBænkpres 4x8\n42');
    expect(lines.map((l) => l.exerciseId)).toEqual(['squat', 'bench']);
  });

  it('a line with only a known exercise name gives 3 sets without reps', () => {
    expect(parseProgramLine(s, 'Planke')).toMatchObject({ exerciseId: 'plank', sets: 3 });
  });

  it('CREATE_TEMPLATE adds a normal template that can be started', () => {
    const lines = parseProgramText(s, 'Squat 3×5\nBænkpres 4x8-12\nUkendt 3x10\nPull-ups 3 x AMRAP');
    const exercises = programTemplateExercises(lines);
    expect(exercises).toEqual([
      { exerciseId: 'squat', sets: 3, repMin: 5, repMax: 5 },
      { exerciseId: 'bench', sets: 4, repMin: 8, repMax: 12 },
      { exerciseId: 'pullup', sets: 3 },
    ]);
    const next = reducer(s, { type: 'CREATE_TEMPLATE', name: 'Mit program', exercises, now: NOW, id: 'tpl-new' });
    const tpl = next.templates.find((t) => t.id === 'tpl-new')!;
    expect(tpl.name).toBe('Mit program');
    expect(tpl.exercises).toHaveLength(3);
    const started = reducer(next, { type: 'START_WORKOUT', templateId: 'tpl-new', now: NOW });
    expect(started.active?.exercises.map((e) => e.exerciseId)).toEqual(['squat', 'bench', 'pullup']);
    expect(started.active?.exercises[0].sets).toHaveLength(3);
    // Skabelonen overlever en gem/indlæs
    expect(loadState(JSON.stringify(next)).templates.find((t) => t.id === 'tpl-new')).toEqual(tpl);
  });

  it('CREATE_TEMPLATE ignores unknown exercises and empty lists, and gives a free name', () => {
    expect(reducer(s, { type: 'CREATE_TEMPLATE', name: 'X', exercises: [], now: NOW })).toBe(s);
    expect(reducer(s, { type: 'CREATE_TEMPLATE', name: 'X', exercises: [{ exerciseId: 'nope', sets: 3 }], now: NOW })).toBe(s);
    const next = reducer(s, { type: 'CREATE_TEMPLATE', name: 'Push', exercises: [{ exerciseId: 'nope', sets: 3 }, { exerciseId: 'bench', sets: 99, repMin: 12, repMax: 8 }], now: NOW, id: 't2' });
    const tpl = next.templates.find((t) => t.id === 't2')!;
    expect(tpl.name).toBe('Push (2)');
    expect(tpl.exercises).toEqual([{ exerciseId: 'bench', sets: 20 }]);
  });

  it('old data loads unchanged', () => {
    const old = initialState();
    expect(loadState(JSON.stringify(old)).templates).toEqual(old.templates);
  });
});

describe('Paste a program with several days (#693)', () => {
  const s = initialState();

  it('splits a text with "Dag 1" and "Dag 2" headings into two days with the right lines', () => {
    const days = parseProgramDays(s, 'Dag 1\nSquat 3×5\nBænkpres 4x8\n\nDag 2\nDeadlift 1x5\nPull-ups 3 x AMRAP');
    expect(days.map((d) => d.title)).toEqual(['Dag 1', 'Dag 2']);
    expect(days[0].lines.map((l) => l.exerciseId)).toEqual(['squat', 'bench']);
    expect(days[1].lines.map((l) => l.exerciseId)).toEqual(['deadlift', 'pullup']);
  });

  it('recognises "Day A", weekdays, markdown and lines ending in ":" as headings', () => {
    expect(programDayHeading('Day A')).toBe('Day A');
    expect(programDayHeading('Mandag – Push')).toBe('Mandag – Push');
    expect(programDayHeading('## Dag 3: Ben')).toBe('Dag 3: Ben');
    expect(programDayHeading('Overkrop:')).toBe('Overkrop');
    expect(programDayHeading('Squat 3×5')).toBeNull();
    expect(programDayHeading('Dagens fokus er teknik')).toBeNull();
    expect(programDayHeading('Push dag')).toBeNull();
    expect(programDayHeading('')).toBeNull();
  });

  it('a paste without headings is one untitled day, like before', () => {
    const days = parseProgramDays(s, 'Squat 3×5\nBænkpres 4x8');
    expect(days).toHaveLength(1);
    expect(days[0].title).toBeNull();
    expect(days[0].lines).toEqual(parseProgramText(s, 'Squat 3×5\nBænkpres 4x8'));
  });

  it('drops headings without exercises and keeps lines before the first heading', () => {
    const days = parseProgramDays(s, 'Planke\nDag 1\nDag 2\nSquat 3x5');
    expect(days.map((d) => d.title)).toEqual([null, 'Dag 2']);
  });

  it('names each template after its heading, prefixed with the program name', () => {
    expect(programDayName('5/3/1', 'Dag 1')).toBe('5/3/1 – Dag 1');
    expect(programDayName('  ', 'Dag 1')).toBe('Dag 1');
    expect(programDayName('', null)).toBe('Mit program');
    expect(programDayName('Fra træneren', null)).toBe('Fra træneren');
  });

  it('CREATE_TEMPLATES adds one template per day with free names', () => {
    const days = parseProgramDays(s, 'Dag 1\nSquat 3×5\nDag 1\nBænkpres 4x8\nDag 2\nUkendt 3x10');
    const next = reducer(s, {
      type: 'CREATE_TEMPLATES',
      now: NOW,
      templates: days.map((d, i) => ({ id: `d${i}`, name: programDayName('', d.title), exercises: programTemplateExercises(d.lines) })),
    });
    expect(next.templates.length).toBe(s.templates.length + 2);
    expect(next.templates.find((t) => t.id === 'd0')!.name).toBe('Dag 1');
    expect(next.templates.find((t) => t.id === 'd1')!.name).toBe('Dag 1 (2)');
    expect(next.templates.find((t) => t.id === 'd2')).toBeUndefined();
    expect(loadState(JSON.stringify(next)).templates).toEqual(next.templates);
  });
});
