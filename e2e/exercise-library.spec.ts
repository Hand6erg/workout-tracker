import { expect, test } from '@playwright/test';
import { seedState } from './seed';

test.beforeEach(async ({ page }) => {
  await seedState(page, null);
  await page.goto('/');
});

test('the exercise list can be filtered by equipment and muscle, and a new exercise has cues (#1102)', async ({ page }) => {
  await page.getByRole('navigation').getByRole('button', { name: /Øvelser/ }).click();
  const rows = page.locator('.fav-row');
  expect(await rows.count()).toBeGreaterThan(250);
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'test-results/library-all.png' });

  await page.getByLabel('Udstyr').selectOption('Kabel');
  await page.getByRole('group', { name: 'Filtrer øvelser' }).getByRole('button', { name: 'Ryg', exact: true }).click();
  await expect(rows.filter({ hasText: 'Siddende kabelroning med bredt greb' })).toBeVisible();
  const texts = await rows.allInnerTexts();
  expect(texts.every((t) => t.includes('Ryg · Kabel'))).toBe(true);
  await expect(page.getByText(`${texts.length} øvelser`, { exact: true })).toBeVisible();
  await page.screenshot({ path: 'test-results/library-cable-back.png' });

  await page.getByRole('button', { name: /^Siddende kabelroning Ryg/ }).click();
  const detail = page.getByRole('dialog', { name: 'Siddende kabelroning' });
  await expect(detail.getByRole('region', { name: 'Teknik' }).getByRole('listitem')).toHaveCount(4);
});

test('a dumbbell exercise is found by its English name and logged (#1102)', async ({ page }) => {
  await page.getByRole('button', { name: 'Start tom træning' }).click();
  const workout = page.getByRole('region', { name: 'Aktiv træning' });
  await workout.getByRole('button', { name: '+ Tilføj øvelser' }).click();
  const picker = page.getByRole('dialog', { name: 'Tilføj øvelser' });
  await picker.getByLabel('Udstyr').selectOption('Håndvægt');
  await picker.getByPlaceholder('Søg efter øvelse').fill('arnold');
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'test-results/library-picker.png' });
  await picker.getByRole('button', { name: /^Arnold press/ }).click();
  await picker.getByRole('button', { name: 'Tilføj (1)' }).click();
  const card = workout.getByRole('article', { name: 'Arnold press', exact: true });
  await card.getByLabel('Vægt sæt 1').fill('16');
  await card.getByLabel('Reps sæt 1').fill('10');
  await card.getByRole('button', { name: 'Udført sæt 1' }).click();
  await page.reload();
  await expect(card.getByLabel('Vægt sæt 1')).toHaveValue('16');
});
