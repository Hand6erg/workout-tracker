import { expect, test, type Page } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
});

async function benchSet(page: Page, n: number, weight: string, reps: string) {
  const bench = page.getByRole('article', { name: 'Bænkpres', exact: true });
  await bench.getByLabel(`Vægt sæt ${n}`).fill(weight);
  await bench.getByLabel(`Reps sæt ${n}`).fill(reps);
  await bench.getByRole('button', { name: `Udført sæt ${n}` }).click();
}

test('"🏆 Rekordchance" på øvelseskortet bliver til "Slået!" og skjules uden forslag (#417)', async ({ page }) => {
  // Første Push: ingen historik → ingen rekordchance
  await page.getByRole('button', { name: 'Start Push' }).click();
  const bench = page.getByRole('article', { name: 'Bænkpres', exact: true });
  await expect(bench.getByTestId('record-chance')).toHaveCount(0);
  for (const n of [1, 2, 3]) await benchSet(page, n, '80', '5');
  await page.getByRole('button', { name: 'Afslut' }).click();
  await page.getByRole('button', { name: 'Bekræft' }).click();
  await page.getByRole('button', { name: 'Luk', exact: true }).click();

  await page.getByRole('button', { name: 'Start Push' }).click();
  const line = bench.getByTestId('record-chance');
  await expect(line).toHaveText('🏆 Rekordchance: 1 rep mere på 80 kg');
  // Øvelser uden historik viser intet
  await expect(page.getByRole('article', { name: 'Militærpres', exact: true }).getByTestId('record-chance')).toHaveCount(0);
  await bench.scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/record-chance.png' });

  await benchSet(page, 1, '80', '6');
  await expect(line).toHaveText('🏆 Rekordchance: ✓ Slået!');

  // Forslag slået fra i Profil → linjen er væk
  await page.getByRole('button', { name: 'Spring over' }).click();
  await page.getByRole('button', { name: 'Minimér' }).click();
  await page.getByRole('button', { name: 'Profil' }).click();
  await page.getByLabel('Vis forslag til næste vægt').uncheck();
  await page.getByRole('button', { name: 'Træning' }).click();
  await page.getByRole('button', { name: 'Fortsæt: Push' }).click();
  await expect(bench).toBeVisible();
  await expect(page.getByTestId('record-chance')).toHaveCount(0);
});
