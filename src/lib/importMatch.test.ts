import { describe, expect, it } from 'vitest';
import { IMPORT_CREATE, importNameRows, importPreview, importPreviewText, initialState, loadState, matchImportExercise, mergeStates, parseImportCsv, personalRecords, previousSetsFor, reducer } from './logic';

const SAMPLE = [
  'Date,Workout Name,Duration,Exercise Name,Set Order,Weight,Reps,Distance,Seconds',
  '2025-01-03 17:30:00,Push,1h,Bench Press (Barbell),1,100,5,0,0',
  '2025-01-03 17:30:00,Push,1h,Bench Press (Barbell),2,105,3,0,0',
  '2025-01-03 17:30:00,Push,1h,Zercher Carry,1,0,0,40,0',
  '2025-01-05 09:00:00,Legs,45m,Squat (Barbell),1,120,3,0,0',
  '2025-01-05 09:00:00,Legs,45m,Copenhagen Hold,1,0,0,0,45',
  '2025-01-05 09:00:00,Legs,45m,Zercher Carry,1,0,0,60,0',
].join('\n');

describe('import fra anden app – navne og import (#473)', () => {
  it('kendte engelske navne matcher indbyggede øvelser; ukendte giver null', () => {
    const s = initialState();
    expect(matchImportExercise(s, 'Bench Press (Barbell)')).toBe('bench');
    expect(matchImportExercise(s, 'Squat (Barbell)')).toBe('squat');
    expect(matchImportExercise(s, 'Pull Up')).toBe('pullup');
    expect(matchImportExercise(s, 'Deadlift (Barbell)')).toBe('deadlift');
    expect(matchImportExercise(s, 'bænkpres')).toBe('bench');
    expect(matchImportExercise(s, 'Bench Press (Dumbbell)')).toBe('db-bench');
    expect(matchImportExercise(s, 'Incline Bench Press (Barbell)')).toBe('incline-bench');
    expect(matchImportExercise(s, 'Bicep Curl (Barbell)')).toBe('barbell-curl');
    expect(matchImportExercise(s, 'Triceps Extension (Cable)')).toBe('overhead-cable-extension');
    expect(matchImportExercise(s, 'Zercher Carry')).toBeNull();
    expect(matchImportExercise(s, '')).toBeNull();
  });

  it('huskede valg vinder over automatisk match', () => {
    const s = { ...initialState(), importMatches: { 'Bench Press (Barbell)': 'incline-db', Ghost: 'findes-ikke' } };
    expect(matchImportExercise(s, 'Bench Press (Barbell)')).toBe('incline-db');
    expect(matchImportExercise(s, 'Ghost')).toBeNull();
  });

  it('importerer træninger, opretter ukendte øvelser én gang og husker valgene', () => {
    const parsed = parseImportCsv(SAMPLE);
    const s0 = initialState();
    const s1 = reducer(s0, { type: 'IMPORT_WORKOUTS', workouts: parsed.workouts });
    expect(s1.history).toHaveLength(2);
    // Nyeste først
    expect(s1.history.map((w) => w.name)).toEqual(['Legs', 'Push']);
    const own = s1.exercises.filter((e) => !s0.exercises.some((x) => x.id === e.id));
    expect(own.map((e) => [e.name, e.kind, e.custom])).toEqual([
      ['Zercher Carry', 'distance', true],
      ['Copenhagen Hold', 'time', true],
    ]);
    const push = s1.history[1];
    expect(push.exercises.map((e) => e.exerciseId)).toEqual(['bench', own[0].id]);
    expect(push.finishedAt).toBe(push.startedAt + 3600_000);
    expect(s1.importMatches['Bench Press (Barbell)']).toBe('bench');
    expect(s1.importMatches['Zercher Carry']).toBe(own[0].id);
    // Begge træninger bruger den samme oprettede øvelse
    expect(s1.history[0].exercises[2].exerciseId).toBe(own[0].id);
    // Rekorder og "Forrige" ser de importerede sæt
    expect(personalRecords(s1, 'bench').heaviest?.weight).toBe(105);
    expect(previousSetsFor(s1.history, null, 'squat').map((x) => x.weight)).toEqual(['120']);
  });

  it('samme træninger igen tilføjer intet', () => {
    const parsed = parseImportCsv(SAMPLE);
    const s1 = reducer(initialState(), { type: 'IMPORT_WORKOUTS', workouts: parsed.workouts });
    const s2 = reducer(s1, { type: 'IMPORT_WORKOUTS', workouts: parseImportCsv(SAMPLE).workouts });
    expect(s2).toBe(s1);
    expect(s2.history).toHaveLength(2);
  });

  it('valgte øvelser og "create" bruges', () => {
    const parsed = parseImportCsv(SAMPLE);
    const s1 = reducer(initialState(), {
      type: 'IMPORT_WORKOUTS',
      workouts: parsed.workouts,
      choices: { 'Bench Press (Barbell)': 'create', 'Zercher Carry': 'deadlift' },
    });
    const bench = s1.history[1].exercises[0].exerciseId;
    expect(bench).not.toBe('bench');
    expect(s1.exercises.find((e) => e.id === bench)).toMatchObject({ name: 'Bench Press (Barbell)', custom: true, muscle: 'Bryst', equipment: 'Stang' });
    expect(s1.history[1].exercises[1].exerciseId).toBe('deadlift');
    expect(s1.importMatches['Zercher Carry']).toBe('deadlift');
  });

  it('en tidligere slettet importeret træning kan importeres igen', () => {
    const parsed = parseImportCsv(SAMPLE);
    const id = parsed.workouts[0].id;
    const s = { ...initialState(), deleted: { [id]: 5 } };
    const s1 = reducer(s, { type: 'IMPORT_WORKOUTS', workouts: parsed.workouts });
    expect(id in s1.deleted).toBe(false);
    expect(s1.history.some((w) => w.id === id)).toBe(true);
  });

  it('gamle data uden importMatches kan læses; ukendte øvelser fjernes', () => {
    const old = { ...initialState() } as Record<string, unknown>;
    delete old.importMatches;
    expect(loadState(JSON.stringify(old)).importMatches).toEqual({});
    const withBad = { ...initialState(), importMatches: { Bench: 'bench', Ghost: 'nope', Bad: 5 } };
    expect(loadState(JSON.stringify(withBad)).importMatches).toEqual({ Bench: 'bench' });
  });

  it('huskede navne overlever fletning mellem enheder', () => {
    const local = { ...initialState(), importMatches: { A: 'bench', B: 'squat' } };
    const remote = { ...initialState(), importMatches: { B: 'deadlift', C: 'row' }, settingsAt: 99 };
    expect(mergeStates(local, remote).importMatches).toEqual({ A: 'bench', B: 'squat', C: 'row' });
  });
});

describe('forhåndsvisning af import (#474)', () => {
  it('tæller nye træninger, sæt, matchede og nye øvelsesnavne', () => {
    const parsed = parseImportCsv(SAMPLE);
    const p = importPreview(initialState(), parsed.workouts);
    expect(p).toMatchObject({ workouts: 2, sets: 6, already: 0, matched: 2, created: 2 });
    expect(importPreviewText(p)).toMatch(/^2 træninger · 6 sæt · fra 3\. jan\.? 2025 til 5\. jan\.? 2025$/);
  });

  it('efter import er intet nyt, og oprettede øvelser tæller som matchede', () => {
    const parsed = parseImportCsv(SAMPLE);
    const s1 = reducer(initialState(), { type: 'IMPORT_WORKOUTS', workouts: [parsed.workouts[0]] });
    const p = importPreview(s1, parsed.workouts);
    expect(p).toMatchObject({ workouts: 1, sets: 3, already: 1, matched: 2, created: 1 });
    const done = reducer(s1, { type: 'IMPORT_WORKOUTS', workouts: parsed.workouts });
    expect(importPreview(done, parsed.workouts)).toMatchObject({ workouts: 0, sets: 0, already: 2 });
    expect(importPreviewText({ workouts: 1, sets: 1, already: 0, from: null, to: null, matched: 0, created: 0 })).toBe('1 træning · 1 sæt');
  });
});

describe('vælg øvelse til importerede navne (#475)', () => {
  it('lister navne med deres match og antal sæt; valg ændrer listen og tællingen', () => {
    const parsed = parseImportCsv(SAMPLE);
    const s = initialState();
    expect(importNameRows(s, parsed.workouts)).toEqual([
      { name: 'Bench Press (Barbell)', exerciseId: 'bench', sets: 2 },
      { name: 'Zercher Carry', exerciseId: null, sets: 2 },
      { name: 'Squat (Barbell)', exerciseId: 'squat', sets: 1 },
      { name: 'Copenhagen Hold', exerciseId: null, sets: 1 },
    ]);
    const choices = { 'Zercher Carry': 'deadlift', 'Squat (Barbell)': IMPORT_CREATE };
    const rows = importNameRows(s, parsed.workouts, choices);
    expect(rows.find((r) => r.name === 'Zercher Carry')?.exerciseId).toBe('deadlift');
    expect(rows.find((r) => r.name === 'Squat (Barbell)')?.exerciseId).toBeNull();
    expect(importPreview(s, parsed.workouts, { 'Zercher Carry': 'deadlift' })).toMatchObject({ matched: 3, created: 1 });
  });

  it('import med valg bruger den valgte øvelse, opretter ingen egen øvelse og husker valget', () => {
    const csv = ['Date,Workout Name,Exercise Name,Set Order,Weight,Reps', '2025-02-01 10:00:00,A,Flat Bench BB,1,80,8'].join('\n');
    const csv2 = ['Date,Workout Name,Exercise Name,Set Order,Weight,Reps', '2025-02-08 10:00:00,A,Flat Bench BB,1,82.5,8'].join('\n');
    const s0 = initialState();
    const before = s0.exercises.length;
    const s1 = reducer(s0, { type: 'IMPORT_WORKOUTS', workouts: parseImportCsv(csv).workouts, choices: { 'Flat Bench BB': 'bench' } });
    expect(s1.exercises.length).toBe(before);
    expect(s1.history[0].exercises[0].exerciseId).toBe('bench');
    expect(s1.importMatches['Flat Bench BB']).toBe('bench');
    // Næste import matcher automatisk
    expect(importNameRows(s1, parseImportCsv(csv2).workouts)).toEqual([{ name: 'Flat Bench BB', exerciseId: 'bench', sets: 1 }]);
  });
});
