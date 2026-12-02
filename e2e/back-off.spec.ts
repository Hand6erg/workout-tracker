import { expect, test, type Page } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto('./');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
});

const card = (page: Page, name: string) => page.getByRole('article', { name, exact: true });

async function setRow(page: Page, name: string, n: number, weight: string, reps: string, tick = true) {
  await card(page, name).getByLabel(`Vægt sæt ${n}`).fill(weight);
  await card(page, name).getByLabel(`Reps sæt ${n}`).fill(reps);
  if (tick) await card(page, name).getByRole('button', { name: `Udført sæt ${n}` }).click();
}

test('"Back-off −10 %" fylder de tomme sæt fra topsættet, og procenten huskes (#466)', async ({ page }) => {
  await page.getByRole('button', { name: 'Start Push' }).click();
  const bench = card(page, 'Bænkpres');

  // Ingen knap før et sæt er krydset af
  await expect(bench.getByRole('button', { name: /Back-off/ })).toHaveCount(0);

  await setRow(page, 'Bænkpres', 1, '100', '3');
  const btn = bench.getByRole('button', { name: 'Back-off −10 %' });
  await expect(btn).toBeVisible();
  await expect(bench.getByTestId('back-off')).toContainText('90 kg × 3');
  await bench.getByTestId('back-off').scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/back-off.png' });

  // Ingen vandret scroll ved telefonbredde
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);

  await btn.click();
  await expect(bench.getByLabel('Vægt sæt 2')).toHaveValue('90');
  await expect(bench.getByLabel('Reps sæt 2')).toHaveValue('3');
  await expect(bench.getByLabel('Vægt sæt 3')).toHaveValue('90');
  await expect(bench.getByLabel('Reps sæt 3')).toHaveValue('3');
  // Alle sæt er udfyldt → knappen forsvinder
  await expect(bench.getByRole('button', { name: /Back-off/ })).toHaveCount(0);

  // Anden øvelse: skift til −15 %, og det huskes efter genindlæsning
  await setRow(page, 'Militærpres', 1, '50', '5');
  const ohp = card(page, 'Militærpres');
  await ohp.getByLabel('Back-off-procent for Militærpres').selectOption('15');
  await expect(ohp.getByRole('button', { name: 'Back-off −15 %' })).toBeVisible();
  await page.reload();
  await expect(card(page, 'Militærpres').getByRole('button', { name: 'Back-off −15 %' })).toBeVisible();
  await expect(card(page, 'Militærpres').getByLabel('Back-off-procent for Militærpres')).toHaveValue('15');
});

test('"1 topsæt + back-off" i en skabelon fylder sættene automatisk, når topsættet krydses af (#467)', async ({ page }) => {
  const legs = page.getByRole('article', { name: 'Skabelon Ben' });
  await legs.getByRole('button', { name: 'Rediger reps i Ben' }).click();
  await page.getByLabel('1 topsæt + back-off for Squat').check();
  await page.screenshot({ path: 'test-results/back-off-template-sheet.png' });
  await page.getByRole('button', { name: 'Gem' }).click();
  await expect(legs).toContainText('Squat 3 sæt (topsæt + back-off)');

  await legs.getByRole('button', { name: 'Start Ben' }).click();
  await setRow(page, 'Squat', 1, '100', '5');
  const squat = card(page, 'Squat');
  await expect(squat.getByLabel('Vægt sæt 2')).toHaveValue('90');
  await expect(squat.getByLabel('Reps sæt 2')).toHaveValue('5');
  await expect(squat.getByLabel('Vægt sæt 3')).toHaveValue('90');
  await expect(squat.getByLabel('Reps sæt 3')).toHaveValue('5');
  await expect(squat.getByRole('status').filter({ hasText: 'Back-off udfyldt' })).toHaveText('Back-off udfyldt: 90 kg × 5');
  await expect(squat.getByRole('button', { name: /Back-off/ })).toHaveCount(0);
  await squat.getByLabel('Vægt sæt 3').scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/back-off-template.png' });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);

  // Øvelser uden flaget fyldes ikke automatisk
  await setRow(page, 'Rumænsk dødløft', 1, '80', '8');
  await expect(card(page, 'Rumænsk dødløft').getByLabel('Vægt sæt 2')).toHaveValue('');
});
