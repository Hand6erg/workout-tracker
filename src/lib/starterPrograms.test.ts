import { describe, expect, it } from 'vitest';
import { initialState, nextInProgram, reducer, STARTER_PROGRAMS, starterProgramInfo } from './logic';
import { MAX_TEMPLATE_REPS } from './types';

describe('færdige programmer (#423)', () => {
  it('har de 4 planer med kun eksisterende øvelser og gyldige rep-intervaller', () => {
    expect(STARTER_PROGRAMS.map((p) => p.name)).toEqual(['Helkrop 2 dage', 'Helkrop 3 dage', 'Over/under 4 dage', 'Push/pull/ben 6 dage']);
    const ids = new Set(initialState().exercises.map((e) => e.id));
    for (const p of STARTER_PROGRAMS) {
      expect(p.workouts.length).toBeGreaterThan(0);
      for (const w of p.workouts) {
        expect(w.exercises.length).toBeGreaterThan(0);
        for (const e of w.exercises) {
          expect(ids.has(e.exerciseId), `${p.id}: ${e.exerciseId}`).toBe(true);
          expect(e.sets).toBeGreaterThan(0);
          if (e.repMin !== undefined || e.repMax !== undefined) {
            expect(e.repMin!).toBeGreaterThanOrEqual(1);
            expect(e.repMin!).toBeLessThanOrEqual(e.repMax!);
            expect(e.repMax!).toBeLessThanOrEqual(MAX_TEMPLATE_REPS);
          }
        }
      }
    }
    expect(new Set(STARTER_PROGRAMS.map((p) => p.id)).size).toBe(STARTER_PROGRAMS.length);
  });

  it('USE_STARTER_PROGRAM tilføjer skabeloner med navnet foran og sætter programmet', () => {
    const s0 = initialState();
    const s1 = reducer(s0, { type: 'USE_STARTER_PROGRAM', programId: 'fullbody-3', now: 1000 });
    expect(s1.templates.slice(0, s0.templates.length)).toEqual(s0.templates);
    const added = s1.templates.slice(s0.templates.length);
    expect(added.map((t) => t.name)).toEqual(['Helkrop 3 dage · A', 'Helkrop 3 dage · B', 'Helkrop 3 dage · C']);
    expect(added[0].exercises[0]).toEqual({ exerciseId: 'squat', sets: 3, repMin: 5, repMax: 8 });
    expect(s1.program).toEqual(added.map((t) => t.id));
    expect(s1.programSkip).toEqual({ after: null, n: 0 });
    expect(nextInProgram(s1)?.name).toBe('Helkrop 3 dage · A');
  });

  it('erstatter et eksisterende program, men beholder de gamle skabeloner', () => {
    let s = reducer(initialState(), { type: 'SET_PROGRAM', templateIds: ['tpl-push', 'tpl-pull'] });
    s = reducer(s, { type: 'SKIP_PROGRAM' });
    s = reducer(s, { type: 'USE_STARTER_PROGRAM', programId: 'fullbody-2', now: 1 });
    expect(s.templates.some((t) => t.id === 'tpl-push')).toBe(true);
    expect(s.program).toHaveLength(2);
    expect(s.program).not.toContain('tpl-push');
    expect(nextInProgram(s)?.name).toBe('Helkrop 2 dage · A');
  });

  it('samme plan to gange giver unikke id\'er og navne med (2); ukendt id ændrer intet', () => {
    const s0 = initialState();
    const s1 = reducer(s0, { type: 'USE_STARTER_PROGRAM', programId: 'fullbody-2', now: 1 });
    const s2 = reducer(s1, { type: 'USE_STARTER_PROGRAM', programId: 'fullbody-2', now: 2 });
    const names = s2.templates.map((t) => t.name);
    expect(names).toContain('Helkrop 2 dage (2) · A');
    expect(names).toContain('Helkrop 2 dage (2) · B');
    expect(new Set(names).size).toBe(names.length);
    expect(new Set(s2.templates.map((t) => t.id)).size).toBe(s2.templates.length);
    expect(s2.program).toEqual(s2.templates.slice(-2).map((t) => t.id));
    expect(reducer(s0, { type: 'USE_STARTER_PROGRAM', programId: 'nope', now: 1 })).toBe(s0);
  });

  it('starterProgramInfo giver dage om ugen og et minut-estimat', () => {
    for (const p of STARTER_PROGRAMS) {
      const info = starterProgramInfo(p);
      expect(info.days).toBe(p.daysPerWeek);
      expect(info.minutes).toBeGreaterThan(0);
      expect(info.minutes % 5).toBe(0);
    }
    expect(starterProgramInfo(STARTER_PROGRAMS[1]).days).toBe(3);
  });
});
