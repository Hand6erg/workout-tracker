import { describe, expect, it } from 'vitest';
import { initialState, loadState, reducer, showStarterCard } from './logic';

describe('"Kom i gang med et færdigt program" card (#425)', () => {
  it('shows for a fresh app with only the built-in templates', () => {
    const s = initialState();
    expect(s.templates.length).toBeLessThanOrEqual(3);
    expect(showStarterCard(s)).toBe(true);
    expect(showStarterCard({ ...s, templates: [] })).toBe(true);
  });

  it('hides once a program exists, with more than 3 templates, or during a workout', () => {
    const s = initialState();
    const withProgram = reducer(s, { type: 'USE_STARTER_PROGRAM', programId: 'fullbody-2', now: 1 });
    expect(withProgram.program.length).toBeGreaterThan(0);
    expect(showStarterCard(withProgram)).toBe(false);
    expect(showStarterCard({ ...s, templates: [...s.templates, { id: 'x', name: 'Egen', exercises: [] }] })).toBe(false);
    const active = reducer(s, { type: 'START_WORKOUT', now: 1 });
    expect(showStarterCard(active)).toBe(false);
  });

  it('"Nej tak" hides it and is remembered', () => {
    const s = reducer(initialState(), { type: 'DISMISS_STARTER_CARD' });
    expect(showStarterCard(s)).toBe(false);
    expect(loadState(JSON.stringify(s)).starterCardDismissed).toBe(true);
  });

  it('old saved data without the field loads as not dismissed', () => {
    const old = { ...initialState() } as Record<string, unknown>;
    delete old.starterCardDismissed;
    expect(loadState(JSON.stringify(old)).starterCardDismissed).toBe(false);
    expect(showStarterCard(loadState(JSON.stringify(old)))).toBe(true);
  });
});
