import { expect, test } from '@playwright/test';
import { seedState } from './seed';

test.beforeEach(async ({ page }) => {
  await seedState(page, null);
  await page.goto('./');
});

test('"Indsæt program" læser teksten, lader en ukendt linje vælge øvelse og opretter skabelonen (#692)', async ({ page }) => {
  await page.getByRole('button', { name: 'Indsæt program' }).click();
  const sheet = page.getByRole('dialog', { name: 'Indsæt program' });
  const create = sheet.getByRole('button', { name: 'Opret skabelon' });
  await expect(create).toBeDisabled();

  await sheet.getByLabel('Navn').fill('Fra træneren');
  await sheet.getByLabel('Programtekst').fill('Squat 3×5\nBænkpres 4x8\nUkendt øvelse 3x10');

  const preview = sheet.getByRole('list', { name: 'Forhåndsvisning' });
  await expect(preview.locator('.paste-line.matched')).toHaveCount(2);
  await expect(preview).toContainText('Squat 3 × 5');
  await expect(preview).toContainText('Bænkpres 4 × 8');
  await expect(preview.getByRole('button', { name: 'Vælg øvelse' })).toHaveCount(1);
  await expect(create).toBeEnabled();

  await preview.getByRole('button', { name: 'Vælg øvelse' }).click();
  const picker = page.getByRole('dialog', { name: 'Tilføj øvelser' });
  await picker.getByPlaceholder('Søg efter øvelse').fill('Roning');
  await picker.getByRole('button', { name: /^Roning/ }).first().click();
  await picker.getByRole('button', { name: /^Tilføj/ }).click();
  await expect(picker).toBeHidden();
  await expect(preview.locator('.paste-line.matched')).toHaveCount(3);
  await expect(preview).toContainText('Roning 3 × 10');

  await create.click();
  await expect(sheet).toBeHidden();
  const card = page.getByRole('article', { name: 'Skabelon Fra træneren' });
  await expect(card).toContainText('Squat 3 × 5, Bænkpres 4 × 8, Roning 3 × 10');

  // Ingen vandret scroll på telefonbredde
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test('"Indsæt program": en linje kan fjernes, og knappen er slået fra uden genkendte linjer (#692)', async ({ page }) => {
  await page.getByRole('button', { name: 'Indsæt program' }).click();
  const sheet = page.getByRole('dialog', { name: 'Indsæt program' });
  await sheet.getByLabel('Programtekst').fill('Squat 3×5\nNoget helt ukendt 3x10');
  await sheet.getByRole('button', { name: 'Fjern Squat' }).click();
  await expect(sheet.getByRole('button', { name: 'Opret skabelon' })).toBeDisabled();
  await sheet.getByRole('button', { name: 'Fjern Noget helt ukendt' }).click();
  await expect(sheet.getByRole('list', { name: 'Forhåndsvisning' })).toBeHidden();
});

test('"Indsæt program": et program med to dage bliver til to skabeloner (#693)', async ({ page }) => {
  await page.getByRole('button', { name: 'Indsæt program' }).click();
  const sheet = page.getByRole('dialog', { name: 'Indsæt program' });
  await sheet.getByLabel('Navn').fill('5x5');
  await sheet.getByLabel('Programtekst').fill('Dag 1\nSquat 3×5\nBænkpres 4x8\n\nDag 2:\nDeadlift 1x5\nPull-ups 3 x AMRAP');

  const preview = sheet.getByRole('list', { name: 'Forhåndsvisning' });
  await expect(preview.locator('.paste-day')).toHaveText(['5x5 – Dag 1', '5x5 – Dag 2']);
  await expect(preview.locator('.paste-line.matched')).toHaveCount(4);
  await page.screenshot({ path: 'test-results/paste-program-days.png' });

  await sheet.getByRole('button', { name: 'Opret 2 skabeloner' }).click();
  await expect(sheet).toBeHidden();
  await expect(page.getByRole('article', { name: 'Skabelon 5x5 – Dag 1' })).toContainText('Squat 3 × 5, Bænkpres 4 × 8');
  await expect(page.getByRole('article', { name: 'Skabelon 5x5 – Dag 2' })).toContainText('Dødløft 1 × 5');
});
