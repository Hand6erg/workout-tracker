import type { Page } from '@playwright/test';

/** The key the app stores its data under in the e2e build (see `STORAGE_KEY` in src/lib/logic/storage.ts). */
export const STATE_KEY = 'loeft-state-v1';

/**
 * Seeds localStorage *before* the app boots (#992).
 *
 * Writing into a running page is flaky: the app saves its own state right after start and can
 * overwrite the seeded data before a reload. These helpers use `addInitScript`, which runs before
 * any app code on every navigation, but each seed is only applied on the first load after it was
 * added (tracked in sessionStorage), so a later `page.reload()` keeps whatever the app has saved
 * since. Calling a helper again later in a test re-seeds on the next navigation.
 *
 * localStorage is cleared first, so each test starts from exactly the seeded items.
 * Call the helper before `page.goto`.
 */
async function addSeed(page: Page, body: string): Promise<void> {
  const id = JSON.stringify(`${Date.now()}-${Math.random()}`);
  await page.addInitScript({
    content: `(() => {
      const flag = '__loeft-e2e-seeded';
      const applied = JSON.parse(sessionStorage.getItem(flag) || '[]');
      if (applied.includes(${id})) return;
      sessionStorage.setItem(flag, JSON.stringify([...applied, ${id}]));
      localStorage.clear();
      ${body}
    })();`,
  });
}

/** Seeds raw localStorage items. Strings are stored as-is (useful for broken data); everything else is JSON-encoded. */
export async function seedStorage(page: Page, items: Record<string, unknown>): Promise<void> {
  const raw = Object.fromEntries(Object.entries(items).map(([k, v]) => [k, typeof v === 'string' ? v : JSON.stringify(v)]));
  await addSeed(page, `for (const [k, v] of Object.entries(${JSON.stringify(raw)})) localStorage.setItem(k, v);`);
}

/** Seeds the app's state (`loeft-state-v1`) before the app boots. Pass `null` for an empty app. */
export async function seedState(page: Page, state: unknown, extra: Record<string, unknown> = {}): Promise<void> {
  await seedStorage(page, state == null ? extra : { [STATE_KEY]: state, ...extra });
}

/**
 * Changes the app's saved state and reloads, without racing the running app (#992).
 *
 * `edit` runs inside the page on the current saved state (so it can use the page's clock and the
 * app's built-in templates and exercises) and may return a value, which is passed back. The result
 * is written by a seed that applies before the app boots on the reload, so the running app can't
 * overwrite it. Other localStorage items are kept. Like `page.evaluate`, `edit` must be
 * self-contained: it can't use variables from the test, only `arg`.
 */
export async function editState<A, R = void>(page: Page, edit: (s: any, arg: A) => R, arg?: A): Promise<R> {
  await page.waitForFunction((k) => localStorage.getItem(k) !== null, STATE_KEY);
  const { items, result } = (await page.evaluate(
    `(() => {
      const key = ${JSON.stringify(STATE_KEY)};
      const s = JSON.parse(localStorage.getItem(key));
      const result = (${edit.toString()})(s, ${JSON.stringify(arg ?? null)});
      const items = {};
      for (let i = 0; i < localStorage.length; i++) items[localStorage.key(i)] = localStorage.getItem(localStorage.key(i));
      items[key] = JSON.stringify(s);
      return { items, result: result === undefined ? null : result };
    })()`,
  )) as { items: Record<string, string>; result: R };
  await seedStorage(page, items);
  await page.reload();
  return result;
}
