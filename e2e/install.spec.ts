import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

/** One finished workout two days ago, so the install card is allowed to show */
async function seedWorkout(page: Page) {
  await page.goto('./');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  // Wait for the app's first save ("app opened today"), so it can't overwrite the seeded history
  await page.waitForFunction(() => (JSON.parse(localStorage.getItem('loeft-state-v1') ?? '{}').installPrompt?.openDays ?? []).length > 0);
  await page.evaluate(() => {
    const key = 'loeft-state-v1';
    const s = JSON.parse(localStorage.getItem(key)!);
    const day = 24 * 3600 * 1000;
    s.history = [
      {
        id: 'w1',
        name: 'Push',
        startedAt: Date.now() - 2 * day,
        finishedAt: Date.now() - 2 * day + 3600 * 1000,
        exercises: [{ id: 'we1', exerciseId: 'bench', sets: [{ id: 's1', weight: '80', reps: '8', rpe: '', done: true }] }],
      },
    ];
    localStorage.setItem(key, JSON.stringify(s));
  });
  await page.reload();
}

test('Android: "Installér Løft" after a finished workout opens the browser prompt; "Ikke nu" hides it for good (#511)', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('./');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  // A brand-new user sees no card
  await expect(page.getByRole('region', { name: 'Installér Løft' })).toHaveCount(0);

  await seedWorkout(page);
  const card = page.getByRole('region', { name: 'Installér Løft' });
  await expect(card).toBeVisible();
  await expect(card).toContainText('Åbner som en rigtig app');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await card.scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/install-card.png' });

  // Without a browser prompt: the menu hint
  await card.getByRole('button', { name: 'Installér' }).click();
  await expect(card.getByText('Åbn browserens menu (⋮) og vælg Installér app.')).toBeVisible();

  // With a (fake) browser prompt: "Installér" opens it
  await page.evaluate(() => {
    const w = window as unknown as { prompted: number };
    w.prompted = 0;
    const e = new Event('beforeinstallprompt', { cancelable: true }) as Event & { prompt: () => Promise<void> };
    e.prompt = async () => void w.prompted++;
    window.dispatchEvent(e);
  });
  await card.getByRole('button', { name: 'Installér' }).click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { prompted: number }).prompted)).toBe(1);

  // "Ikke nu" hides it, also after a reload
  await card.getByRole('button', { name: 'Ikke nu' }).click();
  await expect(card).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Træning', exact: true })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Installér Løft' })).toHaveCount(0);
});

test('the card disappears when the app gets installed (#511)', async ({ page }) => {
  await seedWorkout(page);
  const card = page.getByRole('region', { name: 'Installér Løft' });
  await expect(card).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event('appinstalled')));
  await expect(card).toHaveCount(0);
});

test('no install card when Løft runs as an installed app (#511)', async ({ page }) => {
  await page.addInitScript(() => {
    const orig = window.matchMedia.bind(window);
    window.matchMedia = (q: string) =>
      q.includes('display-mode: standalone') ? ({ ...orig(q), matches: true, media: q } as MediaQueryList) : orig(q);
  });
  await seedWorkout(page);
  await expect(page.getByRole('heading', { name: 'Træning', exact: true })).toBeVisible();
  await expect(page.getByText('Push').first()).toBeAttached();
  await expect(page.getByRole('region', { name: 'Installér Løft' })).toHaveCount(0);
});

const IPHONE_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';

test.describe('iPhone (#512)', () => {
  test.use({ userAgent: IPHONE_UA });

  test('"Installér" on the card opens the 2-step guide; "Forstået" closes it', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await seedWorkout(page);
    const card = page.getByRole('region', { name: 'Installér Løft' });
    await expect(card).toBeVisible();
    await card.getByRole('button', { name: 'Installér' }).click();
    const guide = page.getByRole('dialog', { name: 'Installér på iPhone' });
    await expect(guide).toBeVisible();
    await expect(guide.getByText('1. Tryk på Del-knappen ⬆︎ nederst')).toBeVisible();
    await expect(guide.getByText("2. Vælg 'Føj til hjemmeskærm'")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    await page.screenshot({ path: 'test-results/install-guide-ios.png', animations: 'disabled' });
    await guide.getByRole('button', { name: 'Forstået' }).click();
    await expect(guide).toHaveCount(0);
    // The card stays until "Ikke nu"
    await expect(card).toBeVisible();
  });

  test('Profile: "Installér som app" opens the same guide', async ({ page }) => {
    await page.goto('./');
    await page.getByRole('navigation').getByRole('button', { name: /Profil/ }).click();
    await page.getByRole('button', { name: '📲 Installér som app' }).click();
    await expect(page.getByRole('dialog', { name: 'Installér på iPhone' })).toBeVisible();
    await page.getByRole('button', { name: 'Forstået' }).click();
    await expect(page.getByRole('dialog', { name: 'Installér på iPhone' })).toHaveCount(0);
  });
});

test('Profile: "Installér som app" in a browser tab, "✓ Løft kører som app" when installed (#512)', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('navigation').getByRole('button', { name: /Profil/ }).click();
  const btn = page.getByRole('button', { name: '📲 Installér som app' });
  await expect(btn).toBeVisible();
  await expect(page.getByText('✓ Løft kører som app')).toHaveCount(0);
  // Android without a browser prompt: the menu hint
  await btn.click();
  await expect(page.getByText('Åbn browserens menu (⋮) og vælg Installér app.')).toBeVisible();
});

test('Profile in standalone mode says "✓ Løft kører som app" (#512)', async ({ page }) => {
  await page.addInitScript(() => {
    const orig = window.matchMedia.bind(window);
    window.matchMedia = (q: string) =>
      q.includes('display-mode: standalone') ? ({ ...orig(q), matches: true, media: q } as MediaQueryList) : orig(q);
  });
  await page.goto('./');
  await page.getByRole('navigation').getByRole('button', { name: /Profil/ }).click();
  await expect(page.getByText('✓ Løft kører som app')).toBeVisible();
  await expect(page.getByRole('button', { name: '📲 Installér som app' })).toHaveCount(0);
});
