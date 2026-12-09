import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
});

test('"bench" og "bænkpers" finder Bænkpres i "Tilføj øvelser" (#611)', async ({ page }) => {
  await page.getByRole('button', { name: 'Start Push' }).click();
  await page.getByRole('button', { name: '+ Tilføj øvelser' }).click();
  const dialog = page.getByRole('dialog', { name: 'Tilføj øvelser' });
  const all = dialog.getByRole('list', { name: 'Alle øvelser' });
  await dialog.getByPlaceholder('Søg efter øvelse').fill('bench');
  const first = all.getByRole('button').first();
  await expect(first).toContainText('Bænkpres');
  await expect(first).toContainText('engelsk: bench');
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'test-results/smart-search-picker.png' });

  await dialog.getByPlaceholder('Søg efter øvelse').fill('bænkpers');
  await expect(all.getByRole('button').first()).toContainText('Bænkpres');
  await expect(all.getByRole('button').first()).toContainText('mente du Bænkpres?');
  await all.getByRole('button').first().click();
  await dialog.getByRole('button', { name: 'Tilføj (1)' }).click();
  await expect(page.getByRole('region', { name: 'Aktiv træning' }).getByRole('article', { name: 'Bænkpres', exact: true })).toHaveCount(2);
});

test('ingen fund i "Tilføj øvelser" kan oprettes som ny øvelse (#611)', async ({ page }) => {
  await page.getByRole('button', { name: 'Start Push' }).click();
  await page.getByRole('button', { name: '+ Tilføj øvelser' }).click();
  const dialog = page.getByRole('dialog', { name: 'Tilføj øvelser' });
  await dialog.getByPlaceholder('Søg efter øvelse').fill('Hip thrust');
  await expect(dialog.getByText('Ingen øvelser fundet')).toBeVisible();
  await dialog.getByRole('button', { name: 'Opret “Hip thrust” som ny øvelse' }).click();
  const create = page.getByRole('dialog', { name: 'Ny øvelse' });
  await expect(create.getByLabel('Navn')).toHaveValue('Hip thrust');
  await create.getByRole('button', { name: 'Gem øvelse' }).click();
  await expect(create).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Tilføj (1)' }).click();
  await expect(page.getByRole('region', { name: 'Aktiv træning' }).getByRole('article', { name: 'Hip thrust', exact: true })).toBeVisible();
});

test('"ohp" finder Militærpres i fanen Øvelser (#611)', async ({ page }) => {
  await page.getByRole('navigation').getByRole('button', { name: /Øvelser/ }).click();
  await page.getByPlaceholder('Søg').fill('ohp');
  const rows = page.locator('.fav-row');
  await expect(rows.first()).toContainText('Militærpres');
  await expect(rows.first()).toContainText('engelsk: ohp');
  await page.getByPlaceholder('Søg').fill('bryst');
  await expect(rows.first()).toContainText('muskel: Bryst');
});
