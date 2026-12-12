import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Guard for #992: e2e specs must seed data with the helpers in e2e/seed.ts (seedState, seedStorage,
// editState). Writing to localStorage inside a running page races the app, which saves its own state
// right after start, and made tests flaky.
const WRITE = /localStorage\s*\.\s*(setItem|removeItem|clear)\s*\(/;

/** Line numbers (1-based) where a spec writes to localStorage directly. */
function seedViolations(text: string): number[] {
  return text.split('\n').flatMap((line, i) => (WRITE.test(line) ? [i + 1] : []));
}

describe('e2e seeding guard', () => {
  it('flags the old pattern of writing into a running page', () => {
    const old = `await page.evaluate((s) => {\n  localStorage.setItem('loeft-state-v1', JSON.stringify(s));\n}, state);\nawait page.reload();`;
    expect(seedViolations(old)).toEqual([2]);
    expect(seedViolations(`await page.evaluate(() => localStorage.clear());`)).toEqual([1]);
    expect(seedViolations(`await seedState(page, state);\nawait page.goto('./');`)).toEqual([]);
    expect(seedViolations(`page.evaluate(() => localStorage.getItem('loeft-state-v1'))`)).toEqual([]);
  });

  it('no e2e spec writes to localStorage directly', () => {
    const dir = new URL('../e2e/', import.meta.url);
    const specs = readdirSync(dir).filter((f) => f.endsWith('.spec.ts'));
    expect(specs.length).toBeGreaterThan(0);
    const problems = specs.flatMap((f) =>
      seedViolations(readFileSync(new URL(f, dir), 'utf8')).map((line) => `e2e/${f}:${line}`),
    );
    expect(
      problems,
      'These e2e specs write to localStorage in a running page, which is flaky (#992). ' +
        'Use seedState/seedStorage before page.goto, or editState, from e2e/seed.ts instead.',
    ).toEqual([]);
  });
});
