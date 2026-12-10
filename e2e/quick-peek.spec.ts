import { expect, test, type Page } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
});

async function benchSet(page: Page, n: number, weight: string, reps = '5') {
  const bench = page.getByRole('article', { name: 'Bænkpres', exact: true });
  await bench.getByLabel(`Vægt sæt ${n}`).fill(weight);
  await bench.getByLabel(`Reps sæt ${n}`).fill(reps);
  await bench.getByRole('button', { name: `Udført sæt ${n}` }).click();
}

async function finish(page: Page) {
  await page.getByRole('button', { name: 'Afslut' }).click();
  await page.getByRole('button', { name: 'Bekræft' }).click();
  await page.getByRole('button', { name: 'Luk', exact: true }).click();
}

test('tryk på øvelsens navn viser seneste gange og bedste sæt, og lukning bevarer det skrevne (#621)', async ({ page }) => {
  await page.getByRole('button', { name: 'Start Push' }).click();
  await benchSet(page, 1, '80', '8');
  await benchSet(page, 2, '85', '5');
  await finish(page);

  await page.getByRole('button', { name: 'Start Push' }).click();
  await benchSet(page, 1, '90', '5');
  await finish(page);

  await page.getByRole('button', { name: 'Start Push' }).click();
  const workout = page.getByRole('region', { name: 'Aktiv træning' });
  const bench = workout.getByRole('article', { name: 'Bænkpres', exact: true });
  await bench.getByLabel('Vægt sæt 1').fill('92,5');

  await bench.getByRole('button', { name: 'Kig på Bænkpres' }).click();
  const sheet = page.getByRole('dialog', { name: 'Bænkpres' });
  await expect(sheet.getByRole('region', { name: 'Seneste 3 gange' }).getByRole('listitem')).toHaveCount(2);
  await expect(sheet.getByRole('region', { name: 'Seneste 3 gange' })).toContainText('90 kg × 5');
  await expect(sheet.getByRole('region', { name: 'Bedste sæt' })).toContainText('90 kg × 5');
  await expect(sheet.getByRole('img', { name: /Estimeret 1RM/ })).toBeVisible();
  await page.waitForTimeout(400); // vent på at arket er gledet helt ind før skærmbilledet
  await page.screenshot({ path: 'test-results/quick-peek.png' });

  await sheet.getByRole('button', { name: 'Luk' }).click();
  await expect(sheet).toHaveCount(0);
  await expect(bench.getByLabel('Vægt sæt 1')).toHaveValue('92,5');
});

test('uden historik siger arket det, og "Se hele øvelsen" åbner øvelsessiden og vender tilbage (#621)', async ({ page }) => {
  await page.getByRole('button', { name: 'Start Push' }).click();
  const workout = page.getByRole('region', { name: 'Aktiv træning' });
  const bench = workout.getByRole('article', { name: 'Bænkpres', exact: true });
  await bench.getByRole('button', { name: 'Kig på Bænkpres' }).click();
  const sheet = page.getByRole('dialog', { name: 'Bænkpres' });
  await expect(sheet).toContainText('Ingen tidligere træninger med denne øvelse endnu');

  await sheet.getByRole('button', { name: 'Se hele øvelsen' }).click();
  const detail = page.getByRole('dialog', { name: 'Bænkpres' });
  await expect(detail).toHaveCount(1);
  await expect(detail.getByRole('button', { name: 'Se hele øvelsen' })).toHaveCount(0);
  await detail.getByRole('button', { name: 'Luk' }).first().click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(workout.getByRole('article', { name: 'Bænkpres', exact: true })).toBeVisible();
});
