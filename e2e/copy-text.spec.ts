import { expect, test, type Page } from '@playwright/test';
import { seedState } from './seed';

test.beforeEach(async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  // Ingen del-menu i testen, så knappen bruger udklipsholderen
  await page.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, 'share', { value: undefined, configurable: true });
  });
  await seedState(page, null);
  await page.goto('/');
});

async function finishBench(page: Page) {
  await page.getByRole('button', { name: 'Start tom træning' }).click();
  const workout = page.getByRole('region', { name: 'Aktiv træning' });
  await workout.getByRole('button', { name: '+ Tilføj øvelser' }).click();
  const picker = page.getByRole('dialog', { name: 'Tilføj øvelser' });
  await picker.getByPlaceholder('Søg efter øvelse').fill('bænk');
  await picker.getByRole('button', { name: /^Bænkpres (Bryst|Ryg|Ben|Skuldre|Arme|Mave)/ }).click();
  await picker.getByRole('button', { name: 'Tilføj (1)' }).click();
  const bench = workout.getByRole('article', { name: 'Bænkpres' });
  await bench.getByLabel('Vægt sæt 1').fill('80');
  await bench.getByLabel('Reps sæt 1').fill('8');
  await bench.getByRole('button', { name: 'Udført sæt 1' }).click();
  await workout.getByRole('button', { name: 'Afslut' }).click();
  await workout.getByRole('button', { name: 'Bekræft' }).click();
}

const clipboard = (page: Page) => page.evaluate(() => navigator.clipboard.readText());

test('"Kopiér som tekst" på opsummeringen kopierer træningen (#410)', async ({ page }) => {
  await finishBench(page);
  const summary = page.getByRole('region', { name: 'Opsummering' });
  await summary.getByRole('button', { name: 'Kopiér træningen som tekst' }).click();
  await expect(summary.getByRole('status').filter({ hasText: 'Kopieret' })).toBeVisible();
  const name = (await summary.locator('p.muted').first().textContent())!.trim();
  const text = await clipboard(page);
  expect(text.startsWith(`${name} – `)).toBe(true);
  expect(text).toContain('Bænkpres: 80×8');
  await page.screenshot({ path: 'test-results/copy-text-summary.png', fullPage: true });
});

test('"Kopiér som tekst" virker også fra en træning i Historik (#410)', async ({ page }) => {
  await finishBench(page);
  await page.getByRole('button', { name: 'Luk', exact: true }).click();
  await page.getByRole('button', { name: 'Historik' }).click();
  await page.getByRole('button', { name: /^Træning / }).first().click();
  const detail = page.getByRole('dialog');
  await detail.getByRole('button', { name: 'Kopiér træningen som tekst' }).click();
  await expect(detail.getByRole('status').filter({ hasText: 'Kopieret' })).toBeVisible();
  expect(await clipboard(page)).toContain('Bænkpres: 80×8');
});
