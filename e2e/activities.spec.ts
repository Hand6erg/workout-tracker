import { expect, test } from '@playwright/test';

const KEY = 'loeft-state-v1';

test.beforeEach(async ({ page }) => {
  await page.goto('./');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForFunction((key) => localStorage.getItem(key) !== null, KEY);
});

test('"+ Anden aktivitet": log en løbetur på 30 min, og den er gemt efter genindlæsning (#805)', async ({ page }) => {
  await page.getByRole('button', { name: '+ Anden aktivitet' }).click();
  const sheet = page.getByRole('dialog', { name: 'Anden aktivitet' });
  await expect(sheet).toBeVisible();

  // "Gem" er slået fra uden minutter
  const save = sheet.getByRole('button', { name: 'Gem' });
  await expect(save).toBeDisabled();
  await expect(sheet.getByRole('button', { name: '🏃 Løb' })).toHaveAttribute('aria-pressed', 'true');
  await expect(sheet.getByLabel('Dato')).toBeVisible();
  await expect(sheet.getByLabel('Note (valgfri)')).toBeVisible();

  await sheet.getByRole('button', { name: '30 minutter' }).click();
  await expect(sheet.getByLabel('Minutter', { exact: true })).toHaveValue('30');
  await sheet.getByLabel('Note (valgfri)').fill('Rolig tur');
  await expect(save).toBeEnabled();
  await save.click();

  await expect(sheet).toBeHidden();
  await expect(page.getByRole('status').filter({ hasText: 'Gemt: 🏃 Løb · 30 min' })).toBeVisible();

  await page.reload();
  const activities = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!).activities, KEY);
  expect(activities).toHaveLength(1);
  expect(activities[0]).toMatchObject({ kind: 'løb', minutes: 30, note: 'Rolig tur' });
});

test('"Anden aktivitet": en anden slags og egne minutter, og lukning gemmer intet (#805)', async ({ page }) => {
  await page.getByRole('button', { name: '+ Anden aktivitet' }).click();
  const sheet = page.getByRole('dialog', { name: 'Anden aktivitet' });
  await sheet.getByRole('button', { name: '⚽ Fodbold' }).click();
  await sheet.getByLabel('Minutter', { exact: true }).fill('0');
  await expect(sheet.getByRole('button', { name: 'Gem' })).toBeDisabled();
  await sheet.getByRole('button', { name: 'Luk' }).click();
  await expect(sheet).toBeHidden();

  await page.getByRole('button', { name: '+ Anden aktivitet' }).click();
  await sheet.getByRole('button', { name: '⚽ Fodbold' }).click();
  await sheet.getByLabel('Minutter', { exact: true }).fill('75');
  await sheet.getByRole('button', { name: 'Gem' }).click();
  const activities = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!).activities, KEY);
  expect(activities).toMatchObject([{ kind: 'fodbold', minutes: 75 }]);
});
