import { expect, test } from '@playwright/test';

async function openExercises(page: import('@playwright/test').Page) {
  await page.getByRole('navigation').getByRole('button', { name: /Øvelser/ }).click();
}

test('skjul Benpres fra øvelsessiden – væk fra listen, "Vis skjulte (1)" viser den, og "Vis igen" henter den tilbage (#653)', async ({ page }) => {
  await page.goto('./');
  await openExercises(page);
  const row = page.locator('.fav-row').filter({ hasText: 'Benpres' });
  await expect(row).toHaveCount(1);
  await page.getByRole('button', { name: /^Benpres/ }).click();
  const detail = page.getByRole('dialog', { name: 'Benpres' });
  await detail.getByRole('button', { name: 'Skjul øvelsen' }).click();
  await expect(detail.getByText('Øvelsen er skjult fra listerne')).toBeVisible();
  await detail.getByRole('button', { name: 'Luk' }).click();

  await expect(row).toHaveCount(0);
  await page.reload();
  await openExercises(page);
  await expect(row).toHaveCount(0);
  await page.getByText('Vis skjulte (1)').click();
  const hiddenList = page.getByRole('list', { name: 'Skjulte øvelser' });
  await expect(hiddenList).toContainText('Benpres');
  await hiddenList.getByRole('button', { name: 'Vis Benpres igen' }).click();
  await expect(row).toHaveCount(1);
  await expect(page.getByText(/Vis skjulte/)).toHaveCount(0);
});

test('søgning finder en skjult øvelse, markeret "skjult" (#653)', async ({ page }) => {
  await page.goto('./');
  await openExercises(page);
  await page.getByRole('button', { name: /^Benpres/ }).click();
  await page.getByRole('dialog', { name: 'Benpres' }).getByRole('button', { name: 'Skjul øvelsen' }).click();
  await page.getByRole('dialog', { name: 'Benpres' }).getByRole('button', { name: 'Luk' }).click();

  await page.getByPlaceholder('Søg').fill('benpres');
  const row = page.locator('.fav-row').filter({ hasText: 'Benpres' });
  await expect(row).toHaveCount(1);
  await expect(row).toContainText('skjult');
  await row.getByRole('button', { name: /^Benpres/ }).click();
  await expect(page.getByRole('dialog', { name: 'Benpres' }).getByRole('button', { name: 'Vis igen' })).toBeVisible();
});
