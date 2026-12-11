import type { Page } from '@playwright/test';

/** The key the app stores its data under in the e2e build (see `STORAGE_KEY` in src/lib/logic/storage.ts). */
export const STATE_KEY = 'loeft-state-v1';

/**
 * Seeds localStorage *before* the app boots (#992).
 *
 * Writing into a running page is flaky: the app saves its own state right after start and can
 * overwrite the seeded data before a reload. This uses `addInitScript`, which runs before any app
 * code on every navigation, but only writes on the first load of the tab (guarded by a
 * sessionStorage flag), so a later `page.reload()` keeps whatever the app has saved since.
 *
 * Values that are strings are stored as-is (useful for deliberately broken data); everything else
 * is JSON-encoded. localStorage is cleared first, so each test starts from exactly these items.
 *
 * Call it before `page.goto` (calling it again later in a test re-seeds on the next navigation).
 */
export async function seedStorage(page: Page, items: Record<string, unknown>): Promise<void> {
  const raw = Object.fromEntries(Object.entries(items).map(([k, v]) => [k, typeof v === 'string' ? v : JSON.stringify(v)]));
  const id = `${Date.now()}-${Math.random()}`;
  await page.addInitScript(
    ([seedId, entries]: [string, Record<string, string>]) => {
      // Each seed is applied once per tab; seeding again later in a test replaces the data on the next load.
      const flag = '__loeft-e2e-seeded';
      const applied: string[] = JSON.parse(sessionStorage.getItem(flag) ?? '[]');
      if (applied.includes(seedId)) return;
      sessionStorage.setItem(flag, JSON.stringify([...applied, seedId]));
      localStorage.clear();
      for (const [k, v] of Object.entries(entries)) localStorage.setItem(k, v);
    },
    [id, raw] as [string, Record<string, string>],
  );
}

/** Seeds the app's state (`loeft-state-v1`) before the app boots. Pass `null` for an empty app. */
export async function seedState(page: Page, state: unknown, extra: Record<string, unknown> = {}): Promise<void> {
  await seedStorage(page, state == null ? extra : { [STATE_KEY]: state, ...extra });
}
