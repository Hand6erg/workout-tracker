import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { migrate } from './migrate.js';
import { testPool } from './testdb.js';

const KEY = 'k'.repeat(40);
const base = { DATABASE_URL: 'unused', JWT_SECRET: 's'.repeat(32) };
const config = loadConfig({ ...base, OVERVIEW_TOKEN: KEY, OVERVIEW_USER_EMAIL: 'Owner@Example.com' });

let db: Awaited<ReturnType<typeof testPool>>;
let app: ReturnType<typeof createApp>;
beforeAll(async () => {
  db = await testPool();
  await migrate(db.pool, fileURLToPath(new URL('../migrations', import.meta.url)));
  app = createApp(db.pool, config);
});
afterAll(async () => db.close());

async function account(email: string): Promise<string> {
  const res = await app.request('/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: 'langtkodeord' }),
  });
  return ((await res.json()) as { token: string }).token;
}
const putState = (token: string, state: unknown) =>
  app.request('/state', {
    method: 'PUT',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ state }),
  });
const overview = (key?: string, a = app) => a.request('/overview', key ? { headers: { Authorization: `Bearer ${key}` } } : {});

const now = Date.now();
const workout = {
  id: 'w1',
  name: 'Push',
  startedAt: now - 2 * 3_600_000,
  finishedAt: now - 3_600_000,
  exercises: [{ id: 'e1', exerciseId: 'bench', sets: [{ id: 's1', weight: '100', reps: '5', rpe: '', done: true }] }],
};

describe('GET /overview (#1089)', () => {
  it('is off (404) when OVERVIEW_TOKEN is not set', async () => {
    const off = createApp(db.pool, loadConfig(base));
    expect((await overview(KEY, off)).status).toBe(404);
  });

  it('rejects a missing or wrong key, and login tokens', async () => {
    const login = await account('someone@example.com');
    expect((await overview()).status).toBe(401);
    expect((await overview('x'.repeat(40))).status).toBe(401);
    expect((await overview(login)).status).toBe(401);
  });

  it('says no_data before the owner has synced anything', async () => {
    const res = await overview(KEY);
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'no_data' });
  });

  it("returns the owner's summary – and only the owner's", async () => {
    const owner = await account('owner@example.com');
    const other = await account('other@example.com');
    await putState(other, { history: [{ ...workout, id: 'x', name: 'Andens' }], exercises: [], weeklyGoal: 1 });
    await putState(owner, {
      history: [workout],
      exercises: [{ id: 'bench', name: 'Bænkpres', muscle: 'chest' }],
      weeklyGoal: 3,
      keyLifts: ['bench'],
    });
    const res = await overview(KEY);
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    const body = (await res.json()) as Record<string, any>;
    expect(body.version).toBe(1);
    expect(body.week).toMatchObject({ workouts: 1, goal: 3, volumeKg: 500, minutes: 60 });
    expect(body.lastWorkout).toMatchObject({ title: 'Push', minutes: 60, volumeKg: 500 });
    expect(body.keyLifts[0]).toMatchObject({ name: 'Bænkpres', change4wKg: null });
    // Nothing beyond the summary leaks out
    expect(Object.keys(body).sort()).toEqual(['generatedAt', 'keyLifts', 'lastWorkout', 'recentRecords', 'streakWeeks', 'version', 'week']);
  });

  it('cannot change data with the overview key', async () => {
    const res = await app.request('/state', {
      method: 'PUT',
      headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ state: { history: [] }, baseVersion: 1 }),
    });
    expect(res.status).toBe(401);
    expect((await app.request('/overview', { method: 'POST', headers: { Authorization: `Bearer ${KEY}` } })).status).toBe(404);
    expect((await overview(KEY)).status).toBe(200);
  });

  it('does not crash on odd stored data', async () => {
    const odd = createApp(db.pool, loadConfig({ ...base, OVERVIEW_TOKEN: KEY, OVERVIEW_USER_EMAIL: 'odd@example.com' }));
    await putState(await account('odd@example.com'), { workouts: [{ id: 'w1', name: 'Backup-test' }] });
    const res = await overview(KEY, odd);
    expect(res.status).toBe(200);
    expect(((await res.json()) as { lastWorkout: unknown }).lastWorkout).toBeNull();
  });

  it('refuses a short OVERVIEW_TOKEN at startup', () => {
    expect(() => loadConfig({ ...base, OVERVIEW_TOKEN: 'short' })).toThrow(/OVERVIEW_TOKEN/);
  });
});
