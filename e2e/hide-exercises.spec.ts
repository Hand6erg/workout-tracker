import { expect, test } from '@playwright/test';

async function openExercises(page: import('@playwright/test').Page) {
  await page.getByRole('navigation').getByRole('button', { name: /Øvelser/ }).click();
}

test('skjul Benpres fra øvelsessiden – væk fra listen, "Vis skjulte (1)" viser den, og "Vis igen" henter den tilbage (#653)', async ({ page }) => {
  await page.goto('./');
  await openExercises(page);
  const row = page.locator('.fav-row').filter({ has: page.getByText('Benpres', { exact: true }) });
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
  const row = page.locator('.fav-row').filter({ has: page.getByText('Benpres', { exact: true }) });
  await expect(row).toHaveCount(1);
  await expect(row).toContainText('skjult');
  await row.getByRole('button', { name: /^Benpres/ }).click();
  await expect(page.getByRole('dialog', { name: 'Benpres' }).getByRole('button', { name: 'Vis igen' })).toBeVisible();
});

async function hide(page: import('@playwright/test').Page, name: string) {
  await openExercises(page);
  await page.getByRole('button', { name: new RegExp(`^${name} (Bryst|Ben)`) }).click();
  const detail = page.getByRole('dialog', { name });
  await detail.getByRole('button', { name: 'Skjul øvelsen' }).click();
  await detail.getByRole('button', { name: 'Luk' }).click();
  await page.getByRole('navigation').getByRole('button', { name: /Træn|Start/ }).first().click();
}

test('"Tilføj øvelser" viser ikke en skjult øvelse, før man søger på den – så kan den tilføjes og logges (#654)', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('./');
  await hide(page, 'Benpres');
  await page.getByRole('button', { name: 'Start tom træning' }).click();
  const workout = page.getByRole('region', { name: 'Aktiv træning' });
  await workout.getByRole('button', { name: '+ Tilføj øvelser' }).click();
  const picker = page.getByRole('dialog', { name: 'Tilføj øvelser' });
  await expect(picker.getByRole('button', { name: /^Squat/ }).first()).toBeVisible();
  await expect(picker.getByRole('button', { name: /^Benpres/ })).toHaveCount(0);

  await picker.getByPlaceholder('Søg efter øvelse').fill('benpres');
  const row = picker.getByRole('button', { name: /^Benpres/ });
  await expect(row).toContainText('skjult');
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'test-results/hidden-in-picker.png' });
  await row.click();
  await picker.getByRole('button', { name: 'Tilføj (1)' }).click();
  const legPress = workout.getByRole('article', { name: 'Benpres', exact: true });
  await legPress.getByLabel('Vægt sæt 1').fill('120');
  await legPress.getByLabel('Reps sæt 1').fill('10');
  await legPress.getByRole('button', { name: 'Udført sæt 1' }).click();
  await expect(legPress.getByLabel('Vægt sæt 1')).toHaveValue('120');
});

test('"Byt øvelse" foreslår ikke en skjult øvelse (#654)', async ({ page }) => {
  await page.goto('./');
  await hide(page, 'Dips');
  await page.getByRole('button', { name: 'Start Push' }).click();
  const workout = page.getByRole('region', { name: 'Aktiv træning' });
  await workout.getByRole('article', { name: 'Bænkpres', exact: true }).getByRole('button', { name: 'Byt Bænkpres' }).click();
  const dialog = page.getByRole('dialog', { name: 'Byt øvelse' });
  const suggestions = dialog.getByRole('region', { name: 'Forslag' });
  await expect(suggestions.getByRole('button').first()).toBeVisible();
  await expect(suggestions.getByRole('button', { name: /^Dips/ })).toHaveCount(0);
});
