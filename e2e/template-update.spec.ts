import { expect, test, type Locator, type Page } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
});

async function logSet(card: Locator, n: number) {
  await card.getByLabel(`Vægt sæt ${n}`).fill('40');
  await card.getByLabel(`Reps sæt ${n}`).fill('8');
  await card.getByRole('button', { name: `Udført sæt ${n}` }).click();
}

/** Push med 4 sæt bænkpres og 2 sæt face pull – resten af skabelonen springes over */
async function changedPush(page: Page) {
  await page.getByRole('button', { name: 'Start Push' }).click();
  const workout = page.getByRole('region', { name: 'Aktiv træning' });
  const bench = workout.getByRole('article', { name: 'Bænkpres', exact: true });
  for (const n of [1, 2, 3]) await logSet(bench, n);
  await bench.getByRole('button', { name: '+ Tilføj sæt' }).click();
  await logSet(bench, 4);

  await workout.getByRole('button', { name: '+ Tilføj øvelser' }).click();
  const picker = page.getByRole('dialog', { name: 'Tilføj øvelser' });
  await picker.getByPlaceholder('Søg efter øvelse').fill('face');
  await picker.getByRole('button', { name: /^Face pull/ }).click();
  await picker.getByRole('button', { name: 'Tilføj (1)' }).click();
  const fp = workout.getByRole('article', { name: 'Face pull', exact: true });
  await logSet(fp, 1);
  await fp.getByRole('button', { name: '+ Tilføj sæt' }).click();
  await logSet(fp, 2);

  await page.getByRole('button', { name: 'Afslut' }).click();
  await page.getByRole('button', { name: 'Bekræft' }).click();
}

test('"Opdatér skabelon" på opsummeringen gemmer ændringerne i Push (#489)', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await changedPush(page);
  const card = page.getByRole('region', { name: 'Opdatér skabelonen' });
  await expect(card.getByText('Bænkpres 3 → 4 sæt')).toBeVisible();
  await expect(card.getByText('+ Face pull (2 sæt)')).toBeVisible();
  await expect(card.getByText('− Militærpres')).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  expect(overflow).toBe(false);
  await card.screenshot({ path: 'test-results/template-update-card.png' });

  await card.getByRole('button', { name: 'Opdatér skabelon' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Skabelonen er opdateret' })).toBeVisible();
  await expect(card).toHaveCount(0);
  await page.getByRole('button', { name: 'Luk', exact: true }).click();

  await page.getByRole('button', { name: 'Start Push' }).click();
  const workout = page.getByRole('region', { name: 'Aktiv træning' });
  await expect(workout.getByRole('article', { name: 'Bænkpres', exact: true }).getByLabel('Vægt sæt 4')).toBeVisible();
  const fp = workout.getByRole('article', { name: 'Face pull', exact: true });
  await expect(fp.getByLabel('Vægt sæt 2')).toBeVisible();
  await expect(fp.getByLabel('Vægt sæt 3')).toHaveCount(0);
  await expect(workout.getByRole('article', { name: 'Militærpres', exact: true })).toHaveCount(0);
});

test('"Nej tak" lader skabelonen være (#489)', async ({ page }) => {
  await changedPush(page);
  const card = page.getByRole('region', { name: 'Opdatér skabelonen' });
  await card.getByRole('button', { name: 'Nej tak' }).click();
  await expect(card).toHaveCount(0);
  await page.getByRole('button', { name: 'Luk', exact: true }).click();

  await page.getByRole('button', { name: 'Start Push' }).click();
  const workout = page.getByRole('region', { name: 'Aktiv træning' });
  await expect(workout.getByRole('article', { name: 'Bænkpres', exact: true }).getByLabel('Vægt sæt 4')).toHaveCount(0);
  await expect(workout.getByRole('article', { name: 'Face pull', exact: true })).toHaveCount(0);
  await expect(workout.getByRole('article', { name: 'Militærpres', exact: true })).toBeVisible();
});
