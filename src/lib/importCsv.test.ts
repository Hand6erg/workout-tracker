import { describe, expect, it } from 'vitest';
import { parseCsvRows, parseImportCsv, parseImportDate, parseImportDuration } from './logic';

const local = (y: number, m: number, d: number, h = 0, mi = 0) => new Date(y, m - 1, d, h, mi).getTime();

const SAMPLE = [
  'Date,Workout Name,Duration,Exercise Name,Set Order,Weight,Reps,Distance,Seconds,Notes,Workout Notes,RPE',
  '2025-01-03 17:30:00,Push,1h 5m,Bench Press (Barbell),1,100,5,0,0,,god dag,8',
  '2025-01-03 17:30:00,Push,1h 5m,Bench Press (Barbell),2,100,5,0,0,,god dag,',
  '2025-01-03 17:30:00,Push,1h 5m,Plank,1,0,0,0,60,,god dag,',
  '2025-01-03 17:30:00,Push,1h 5m,Bench Press (Barbell),3,97.5,6,0,0,,god dag,',
  '2025-01-03 17:30:00,Push,1h 5m,Rest Timer,Rest Timer,0,0,0,90,,,',
  '2025-01-05 09:00:00,Legs,45m,Squat (Barbell),1,120,3,0,0,,,',
  '2025-01-05 09:00:00,Legs,45m,Running,1,0,0,2500,600,,,',
].join('\n');

describe('import fra anden app – CSV (#472)', () => {
  it('to træninger med vægt/reps-, tids- og distancesæt', () => {
    const r = parseImportCsv(SAMPLE);
    expect(r.error).toBeNull();
    expect(r.problems).toEqual([]);
    expect(r.exerciseNames).toEqual(['Bench Press (Barbell)', 'Plank', 'Squat (Barbell)', 'Running']);
    expect(r.workouts).toHaveLength(2);
    const [push, legs] = r.workouts;
    expect(push).toMatchObject({ name: 'Push', startedAt: local(2025, 1, 3, 17, 30), note: 'god dag' });
    expect(push.finishedAt).toBe(push.startedAt + 65 * 60_000);
    expect(push.exercises.map((e) => e.name)).toEqual(['Bench Press (Barbell)', 'Plank']);
    expect(push.exercises[0].sets.map((s) => [s.weight, s.reps, s.rpe, s.done])).toEqual([
      ['100', '5', '8', true],
      ['100', '5', '', true],
      ['97,5', '6', '', true],
    ]);
    expect(push.exercises[1].sets[0]).toMatchObject({ weight: '', reps: '', seconds: '60' });
    expect(legs.finishedAt).toBe(legs.startedAt + 45 * 60_000);
    expect(legs.exercises[1].sets[0]).toMatchObject({ meters: '2500', seconds: '600' });
    // Unikke sæt-id'er
    const ids = r.workouts.flatMap((w) => w.exercises.flatMap((e) => e.sets.map((s) => s.id)));
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('samme tekst giver samme id’er hver gang', () => {
    const a = parseImportCsv(SAMPLE);
    const b = parseImportCsv(SAMPLE);
    expect(a.workouts.map((w) => w.id)).toEqual(b.workouts.map((w) => w.id));
    expect(a.workouts[0].exercises[0].sets.map((s) => s.id)).toEqual(b.workouts[0].exercises[0].sets.map((s) => s.id));
    expect(a.workouts[0].id).not.toBe(a.workouts[1].id);
  });

  it('semikolon, citerede kommaer, Windows-linjeskift og komma-decimaler', () => {
    const text = '﻿Dato;Træning;Øvelse;Vægt;Reps\r\n03.01.2025 18:00;"Overkrop; tung";"Row, Barbell";"82,5";8\r\n03.01.2025 18:00;"Overkrop; tung";"Row, Barbell";80;"8"\r\n';
    const r = parseImportCsv(text);
    expect(r.error).toBeNull();
    expect(r.workouts).toHaveLength(1);
    expect(r.workouts[0]).toMatchObject({ name: 'Overkrop; tung', startedAt: local(2025, 1, 3, 18) });
    expect(r.workouts[0].exercises[0].name).toBe('Row, Barbell');
    expect(r.workouts[0].exercises[0].sets.map((s) => s.weight)).toEqual(['82,5', '80']);
  });

  it('citerede felter med komma og linjeskift', () => {
    expect(parseCsvRows('a,b\n"x, y","linje 1\nlinje 2"\n"sagde ""hej""",2')).toEqual([
      ['a', 'b'],
      ['x, y', 'linje 1\nlinje 2'],
      ['sagde "hej"', '2'],
    ]);
  });

  it('lb-kolonner og en lb-enhed omregnes til kg', () => {
    const r = parseImportCsv('Date,Exercise Name,Weight (lbs),Reps\n2025-02-01,Bench,225,5\n');
    expect(r.workouts[0].exercises[0].sets[0].weight).toBe('102,06');
    const u = parseImportCsv('Date,Exercise,Weight,Weight Unit,Reps\n2025-02-01,Bench,100,lbs,5\n2025-02-01,Squat,100,kg,5\n');
    expect(u.workouts[0].exercises.map((e) => e.sets[0].weight)).toEqual(['45,36', '100']);
  });

  it('ødelagte rækker giver en dansk besked, resten bruges', () => {
    const r = parseImportCsv('Date,Exercise Name,Weight,Reps\n2025-02-01,Bench,100,5\nikke en dato,Bench,100,5\n2025-02-01,,100,5\n2025-02-01,Bench,abc,5\n2025-02-01,Bench,,\n');
    expect(r.error).toBeNull();
    expect(r.workouts[0].exercises[0].sets).toHaveLength(1);
    expect(r.problems).toEqual(['Række 3: ukendt dato "ikke en dato".', 'Række 4: mangler øvelsens navn.', 'Række 5: kan ikke læse "abc".']);
    expect(r.workouts[0].name).toBe('Importeret træning');
  });

  it('en fil uden de nødvendige kolonner giver en klar dansk fejl', () => {
    expect(parseImportCsv('Name,Weight,Reps\nBench,100,5').error).toBe('Filen mangler kolonnerne: Dato (Date), Øvelse (Exercise Name).');
    expect(parseImportCsv('Date,Exercise\n2025-01-01,Bench').error).toBe('Filen mangler kolonner med vægt, reps, tid eller distance.');
    expect(parseImportCsv('').error).toMatch(/tom/);
    expect(parseImportCsv('Date,Exercise,Reps\nfoo,Bench,5').error).toBe('Der blev ikke fundet nogen sæt i filen.');
  });

  it('datoer og varigheder i almindelige formater', () => {
    expect(parseImportDate('2025-01-03')).toBe(local(2025, 1, 3));
    expect(parseImportDate('2025-01-03T07:05:00')).toBe(local(2025, 1, 3, 7, 5));
    expect(parseImportDate('2025-01-03T07:05:00Z')).toBe(Date.UTC(2025, 0, 3, 7, 5));
    expect(parseImportDate('1/3/2025 5:30 PM')).toBe(local(2025, 1, 3, 17, 30));
    expect(parseImportDate('25/3/2025')).toBe(local(2025, 3, 25));
    expect(parseImportDate('3.1.2025')).toBe(local(2025, 1, 3));
    expect(parseImportDate('2025-02-30')).toBeNull();
    expect(parseImportDate('i går')).toBeNull();
    expect(parseImportDuration('1h 5m')).toBe(3900);
    expect(parseImportDuration('45m')).toBe(2700);
    expect(parseImportDuration('1:05:00')).toBe(3900);
    expect(parseImportDuration('3900')).toBe(3900);
    expect(parseImportDuration('')).toBeNull();
  });

});
