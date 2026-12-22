import { expect, test } from '@playwright/test';
import { seedState } from './seed';

test.beforeEach(async ({ page }) => {
  await seedState(page, null);
  await page.goto('/');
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
  await dialog.getByPlaceholder('Søg efter øvelse').fill('Tårnløft');
  await expect(dialog.getByText('Ingen øvelser fundet')).toBeVisible();
  await dialog.getByRole('button', { name: 'Opret “Tårnløft” som ny øvelse' }).click();
  const create = page.getByRole('dialog', { name: 'Ny øvelse' });
  await expect(create.getByLabel('Navn')).toHaveValue('Tårnløft');
  await create.getByRole('button', { name: 'Gem øvelse' }).click();
  await expect(create).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Tilføj (1)' }).click();
  await expect(page.getByRole('region', { name: 'Aktiv træning' }).getByRole('article', { name: 'Tårnløft', exact: true })).toBeVisible();
});

test('"ohp" finder Militærpres i fanen Øvelser (#611)', async ({ page }) => {
  await page.getByRole('navigation').getByRole('button', { name: /Øvelser/ }).click();
  await page.getByPlaceholder('Søg').fill('ohp');
  const rows = page.locator('.fav-row');
  await expect(rows.first()).toContainText('Militærpres');
  await expect(rows.first()).toContainText('engelsk: ohp');
  await page.getByPlaceholder('Søg').fill('bryst');
  await expect(rows.filter({ hasText: 'Skrå bænkpres med stang' })).toContainText('muskel: Bryst');
});

test('"deadlift" finder Dødløft i "Byt øvelse" og kan vælges (#612)', async ({ page }) => {
  await page.getByRole('button', { name: 'Start Push' }).click();
  const workout = page.getByRole('region', { name: 'Aktiv træning' });
  await workout.getByRole('article', { name: 'Bænkpres', exact: true }).getByRole('button', { name: 'Byt Bænkpres' }).click();
  const dialog = page.getByRole('dialog', { name: 'Byt øvelse' });
  const results = dialog.getByRole('region', { name: 'Søgeresultater' });
  await dialog.getByLabel('Søg i alle øvelser').fill('dødløt');
  await expect(results.getByRole('button').first()).toContainText('mente du Dødløft?');
  await dialog.getByLabel('Søg i alle øvelser').fill('deadlift');
  const first = results.getByRole('button').first();
  await expect(first).toContainText('Dødløft');
  await expect(first).toContainText('engelsk: deadlift');
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'test-results/smart-search-swap.png' });
  await first.click();
  await expect(dialog).toHaveCount(0);
  await expect(workout.getByRole('article', { name: 'Dødløft', exact: true })).toBeVisible();
});

test('"deadlift" finder træninger med Dødløft i Historik (#612)', async ({ page }) => {
  await page.getByRole('button', { name: 'Start tom træning' }).click();
  const workout = page.getByRole('region', { name: 'Aktiv træning' });
  await workout.getByRole('button', { name: '+ Tilføj øvelser' }).click();
  const picker = page.getByRole('dialog', { name: 'Tilføj øvelser' });
  await picker.getByPlaceholder('Søg efter øvelse').fill('dødløft');
  await picker.getByRole('button', { name: /^Dødløft/ }).first().click();
  await picker.getByRole('button', { name: 'Tilføj (1)' }).click();
  const card = workout.getByRole('article', { name: 'Dødløft', exact: true });
  await card.getByLabel('Vægt sæt 1').fill('140');
  await card.getByLabel('Reps sæt 1').fill('5');
  await card.getByRole('button', { name: 'Udført sæt 1' }).click();
  await workout.getByRole('button', { name: 'Afslut' }).click();
  await workout.getByRole('button', { name: 'Bekræft' }).click();
  await page.getByRole('button', { name: 'Luk', exact: true }).click();

  await page.getByRole('button', { name: 'Historik' }).click();
  await page.getByRole('searchbox', { name: 'Søg i historik' }).fill('deadlift');
  const cards = page.getByRole('button', { name: /^Træning / });
  await expect(cards).toHaveCount(1);
  await expect(cards.first().locator('tr.search-hit mark')).toHaveText('Dødløft');
  await page.screenshot({ path: 'test-results/smart-search-history.png' });
});
