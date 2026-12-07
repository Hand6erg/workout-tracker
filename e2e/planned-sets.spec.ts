import { expect, test, type Page } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 780 });
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
});

/** Starter Push, udfylder alle sæt og krydser alle undtagen de sidste `skip` af. Returnerer antal sæt. */
async function pushWithAllBut(page: Page, skip: number) {
  await page.getByRole('button', { name: 'Start Push' }).click();
  const workout = page.getByRole('region', { name: 'Aktiv træning' });
  const weights = workout.getByLabel(/^Vægt sæt \d+$/);
  const reps = workout.getByLabel(/^Reps sæt \d+$/);
  const ticks = workout.getByRole('button', { name: /^Udført sæt \d+$/ });
  const n = await ticks.count();
  expect(n).toBeGreaterThan(3);
  for (let i = 0; i < n; i++) {
    await weights.nth(i).fill('40');
    await reps.nth(i).fill('8');
  }
  for (let i = 0; i < n - skip; i++) await ticks.nth(i).click();
  return n;
}

test('opsummering og Historik viser "Du nåede N−2 af N planlagte sæt" (#577)', async ({ page }) => {
  const n = await pushWithAllBut(page, 2);
  await page.getByRole('button', { name: 'Afslut' }).click();
  await page.getByRole('button', { name: /^Gem kun afkrydsede sæt/ }).click();

  const summary = page.getByRole('region', { name: 'Opsummering' });
  await expect(summary.getByLabel('Planlagte sæt')).toHaveText(`Du nåede ${n - 2} af ${n} planlagte sæt`);
  await page.screenshot({ path: 'test-results/planned-sets.png' });
  await summary.getByRole('button', { name: 'Luk' }).click();

  await page.getByRole('button', { name: 'Historik' }).click();
  await page.getByRole('button', { name: 'Træning Push' }).click();
  await expect(page.getByRole('dialog').getByLabel('Planlagte sæt')).toHaveText(`Du nåede ${n - 2} af ${n} planlagte sæt`);
});

test('alle sæt klaret giver "Du nåede alle N planlagte sæt 💪" (#577)', async ({ page }) => {
  const n = await pushWithAllBut(page, 0);
  await page.getByRole('button', { name: 'Afslut' }).click();
  await page.getByRole('button', { name: 'Bekræft' }).click();
  const summary = page.getByRole('region', { name: 'Opsummering' });
  await expect(summary.getByLabel('Planlagte sæt')).toHaveText(`Du nåede alle ${n} planlagte sæt 💪`);
});

test('gamle træninger uden planlagte sæt viser ingen linje (#577)', async ({ page }) => {
  await pushWithAllBut(page, 0);
  await page.getByRole('button', { name: 'Afslut' }).click();
  await page.getByRole('button', { name: 'Bekræft' }).click();
  await page.getByRole('region', { name: 'Opsummering' }).getByRole('button', { name: 'Luk' }).click();
  // Fjern feltet, som om træningen var gemt før #575
  await page.evaluate(() => {
    const raw = JSON.parse(localStorage.getItem('loeft-state-v1')!);
    for (const w of raw.history) delete w.plannedSets;
    localStorage.setItem('loeft-state-v1', JSON.stringify(raw));
  });
  await page.reload();
  await page.getByRole('button', { name: 'Historik' }).click();
  await page.getByRole('button', { name: 'Træning Push' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByLabel('Planlagte sæt')).toHaveCount(0);
});
