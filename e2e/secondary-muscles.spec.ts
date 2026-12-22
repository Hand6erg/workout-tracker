import { expect, test } from '@playwright/test';
import { seedState } from './seed';

test.beforeEach(async ({ page }) => {
  await seedState(page, null);
  await page.goto('./');
  await page.getByRole('navigation').getByRole('button', { name: /Øvelser/ }).click();
});

test('built-in exercise page shows its primary and secondary muscles', async ({ page }) => {
  await page.getByPlaceholder(/Søg/).first().fill('Bænkpres');
  await page.getByRole('button', { name: /^Bænkpres/ }).first().click();
  const detail = page.getByRole('dialog', { name: 'Bænkpres' });
  await expect(detail).toContainText('Primær: Bryst · Sekundær: Arme, Skuldre');
  // Indbyggede øvelser kan ikke ændres
  await expect(detail.getByRole('group', { name: 'Sekundære muskler' })).toHaveCount(0);
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'test-results/secondary-builtin.png' });
});

test('own exercise: pick secondary muscles, and they survive a reload', async ({ page }) => {
  await page.getByRole('button', { name: '+ Ny' }).click();
  const dialog = page.getByRole('dialog', { name: 'Ny øvelse' });
  await dialog.getByLabel('Navn').fill('Tårnløft');
  const chips = dialog.getByRole('group', { name: 'Sekundære muskler' });
  // Den primære (Bryst) er ikke et valg
  await expect(chips.getByRole('button', { name: 'Bryst' })).toHaveCount(0);
  await chips.getByRole('button', { name: 'Ben' }).click();
  // Skift primær til Ben → Ben forsvinder fra de sekundære
  await dialog.getByLabel('Muskelgruppe').selectOption('Ben');
  await expect(chips.getByRole('button', { name: 'Ben' })).toHaveCount(0);
  await chips.getByRole('button', { name: 'Mave' }).click();
  await expect(chips.getByRole('button', { name: 'Mave' })).toHaveAttribute('aria-pressed', 'true');
  await page.screenshot({ path: 'test-results/secondary-new.png' });
  await dialog.getByRole('button', { name: 'Gem øvelse' }).click();

  await page.getByRole('button', { name: /^Tårnløft (Bryst|Ryg|Ben|Skuldre|Arme|Mave)/ }).click();
  let detail = page.getByRole('dialog', { name: 'Tårnløft' });
  await expect(detail).toContainText('Primær: Ben · Sekundær: Mave');

  await page.reload();
  await page.getByRole('navigation').getByRole('button', { name: /Øvelser/ }).click();
  await page.getByRole('button', { name: /^Tårnløft/ }).click();
  detail = page.getByRole('dialog', { name: 'Tårnløft' });
  await expect(detail).toContainText('Primær: Ben · Sekundær: Mave');

  // Kan også ændres på øvelsens side
  await detail.getByRole('group', { name: 'Sekundære muskler' }).getByRole('button', { name: 'Ryg' }).click();
  await expect(detail).toContainText('Primær: Ben · Sekundær: Mave, Ryg');
  await page.screenshot({ path: 'test-results/secondary-detail.png' });
});
