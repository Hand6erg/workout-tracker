import { expect, test } from '@playwright/test';
import { seedState } from './seed';

test.beforeEach(async ({ page }) => {
  await seedState(page, null);
  await page.goto('./');
  await page.getByRole('navigation').getByRole('button', { name: /Profil/ }).click();
});

test('tilføj "Hjemme" med 15 kg stang og få skiver – gemt efter genindlæsning (#503)', async ({ page }) => {
  const section = page.getByRole('region', { name: 'Træningssteder' });
  await section.getByRole('button', { name: '+ Tilføj træningssted' }).click();
  await section.getByLabel('Navn på træningssted').fill('Hjemme');
  await section.getByRole('button', { name: 'Tilføj', exact: true }).click();

  const home = section.getByRole('region', { name: 'Træningssted Hjemme' });
  await home.getByLabel('Stangvægt').selectOption('15');
  const plates = home.getByRole('group', { name: 'Skiver' });
  for (const p of ['25 kg', '20 kg', '15 kg', '1,25 kg']) await plates.getByRole('button', { name: p, exact: true }).click();
  await home.getByRole('group', { name: 'Udstyr der mangler' }).getByRole('button', { name: 'Kabel' }).click();

  await page.reload();
  await page.getByRole('navigation').getByRole('button', { name: /Profil/ }).click();
  const home2 = page.getByRole('region', { name: 'Træningssted Hjemme' });
  await expect(home2.getByLabel('Stangvægt')).toHaveValue('15');
  const plates2 = home2.getByRole('group', { name: 'Skiver' });
  for (const p of ['10 kg', '5 kg', '2,5 kg']) await expect(plates2.getByRole('button', { name: p, exact: true })).toHaveAttribute('aria-pressed', 'true');
  for (const p of ['25 kg', '20 kg', '15 kg', '1,25 kg']) await expect(plates2.getByRole('button', { name: p, exact: true })).toHaveAttribute('aria-pressed', 'false');
  await expect(home2.getByRole('group', { name: 'Udstyr der mangler' }).getByRole('button', { name: 'Kabel' })).toHaveAttribute('aria-pressed', 'true');
  // Det første sted er uændret
  await expect(page.getByRole('region', { name: 'Træningssted Mit gym' }).getByLabel('Stangvægt')).toHaveValue('20');
  await home2.scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/gyms.png' });
});

test('omdøb "Mit gym" og slet et sted med bekræftelse (#503)', async ({ page }) => {
  const section = page.getByRole('region', { name: 'Træningssteder' });
  // Kun ét sted: ingen slet-knap
  await expect(section.getByRole('button', { name: /^Slet/ })).toHaveCount(0);

  await section.getByRole('region', { name: 'Træningssted Mit gym' }).getByLabel('Navn').fill('Fitnesscenter');
  const gym = section.getByRole('region', { name: 'Træningssted Fitnesscenter' });
  await expect(gym).toBeVisible();

  await section.getByRole('button', { name: '+ Tilføj træningssted' }).click();
  await section.getByLabel('Navn på træningssted').fill('Hotel');
  await section.getByRole('button', { name: 'Tilføj', exact: true }).click();
  const hotel = section.getByRole('region', { name: 'Træningssted Hotel' });
  await expect(hotel).toBeVisible();

  await hotel.getByRole('button', { name: 'Slet Hotel' }).click();
  await expect(hotel).toBeVisible();
  await hotel.getByRole('button', { name: 'Tryk igen for at slette' }).click();
  await expect(hotel).toHaveCount(0);
  await expect(section.getByRole('button', { name: /^Slet/ })).toHaveCount(0);

  await page.reload();
  await page.getByRole('navigation').getByRole('button', { name: /Profil/ }).click();
  await expect(page.getByRole('region', { name: 'Træningssted Fitnesscenter' })).toBeVisible();
});

async function addHome(page: import('@playwright/test').Page) {
  const section = page.getByRole('region', { name: 'Træningssteder' });
  await section.getByRole('region', { name: 'Træningssted Mit gym' }).getByLabel('Navn').fill('Fitnesscenter');
  await section.getByRole('button', { name: '+ Tilføj træningssted' }).click();
  await section.getByLabel('Navn på træningssted').fill('Hjemme');
  await section.getByRole('button', { name: 'Tilføj', exact: true }).click();
  const home = section.getByRole('region', { name: 'Træningssted Hjemme' });
  await home.getByLabel('Stangvægt').selectOption('15');
  const plates = home.getByRole('group', { name: 'Skiver' });
  for (const p of ['25 kg', '20 kg', '15 kg', '1,25 kg']) await plates.getByRole('button', { name: p, exact: true }).click();
}

async function platesFor55(page: import('@playwright/test').Page) {
  await page.getByRole('navigation').getByRole('button', { name: /Øvelser/ }).click();
  await page.getByRole('button', { name: /^Bænkpres/ }).first().click();
  const detail = page.getByRole('dialog', { name: 'Bænkpres' });
  const table = detail.getByRole('region', { name: 'Procenttabel' });
  await table.getByRole('button', { name: /Procenttabel/ }).click();
  await table.getByLabel('Testet 1RM (kg)').fill('110');
  await table.getByRole('button', { name: '50 % – 55 kg' }).click();
  const text = await table.locator('.pct-plates').innerText();
  await detail.getByRole('button', { name: 'Luk', exact: true }).click();
  return text;
}

test('vælg sted på startskærmen og i træningen; stedet vises i Historik (#504)', async ({ page }) => {
  await addHome(page);
  await page.getByRole('navigation').getByRole('button', { name: /Træning/ }).click();
  const picker = page.getByLabel('Træningssted');
  await expect(picker).toHaveValue(/.+/);
  await picker.selectOption({ label: 'Hjemme' });

  // 55 kg på 15 kg stang = 20 kg pr. side
  expect(await platesFor55(page)).toBe('10 + 10 pr. side');

  // Skift til Fitnesscenter i træningen → 20 kg stang
  await page.getByRole('navigation').getByRole('button', { name: /Træning/ }).click();
  await page.getByRole('button', { name: 'Start tom træning' }).click();
  const workout = page.getByRole('region', { name: 'Aktiv træning' });
  await expect(workout.getByLabel('Træningssted')).toBeVisible();
  await page.screenshot({ path: 'test-results/gym-picker-workout.png' });
  await workout.getByLabel('Træningssted').selectOption({ label: 'Fitnesscenter' });
  await workout.getByRole('button', { name: 'Minimér' }).click();
  expect(await platesFor55(page)).toBe('15 + 2,5 pr. side');

  // Tilbage til Hjemme og afslut med ét sæt
  await page.getByRole('navigation').getByRole('button', { name: /Træning/ }).click();
  await page.locator('.minibar').click();
  await expect(workout).toBeVisible();
  await workout.getByLabel('Træningssted').selectOption({ label: 'Hjemme' });
  await workout.getByRole('button', { name: '+ Tilføj øvelser' }).click();
  const add = page.getByRole('dialog', { name: 'Tilføj øvelser' });
  await add.getByPlaceholder('Søg efter øvelse').fill('bænk');
  await add.getByRole('button', { name: /^Bænkpres (Bryst|Ryg|Ben|Skuldre|Arme|Mave)/ }).click();
  await add.getByRole('button', { name: 'Tilføj (1)' }).click();
  const bench = workout.getByRole('article', { name: 'Bænkpres' });
  await bench.getByLabel('Vægt sæt 1').fill('55');
  await bench.getByLabel('Reps sæt 1').fill('5');
  await bench.getByRole('button', { name: 'Udført sæt 1' }).click();
  await workout.getByRole('button', { name: 'Afslut' }).click();
  await workout.getByRole('button', { name: 'Bekræft' }).click();
  await page.getByRole('button', { name: 'Luk', exact: true }).click();

  await page.getByRole('navigation').getByRole('button', { name: /Historik/ }).click();
  const card = page.getByRole('button', { name: /^Træning / }).first();
  await expect(card).toContainText('📍 Hjemme');
  await page.screenshot({ path: 'test-results/gym-history.png' });
  await card.click();
  await expect(page.getByRole('dialog')).toContainText('📍 Hjemme');
});

test('med ét sted vises hverken vælger eller mærke (#504)', async ({ page }) => {
  await page.getByRole('navigation').getByRole('button', { name: /Træning/ }).click();
  await expect(page.getByLabel('Træningssted')).toHaveCount(0);
  await page.getByRole('button', { name: 'Start tom træning' }).click();
  const workout = page.getByRole('region', { name: 'Aktiv træning' });
  await expect(workout.getByLabel('Træningssted')).toHaveCount(0);
  await workout.getByRole('button', { name: '+ Tilføj øvelser' }).click();
  const add = page.getByRole('dialog', { name: 'Tilføj øvelser' });
  await add.getByPlaceholder('Søg efter øvelse').fill('bænk');
  await add.getByRole('button', { name: /^Bænkpres (Bryst|Ryg|Ben|Skuldre|Arme|Mave)/ }).click();
  await add.getByRole('button', { name: 'Tilføj (1)' }).click();
  const bench = workout.getByRole('article', { name: 'Bænkpres' });
  await bench.getByLabel('Vægt sæt 1').fill('60');
  await bench.getByLabel('Reps sæt 1').fill('5');
  await bench.getByRole('button', { name: 'Udført sæt 1' }).click();
  await workout.getByRole('button', { name: 'Afslut' }).click();
  await workout.getByRole('button', { name: 'Bekræft' }).click();
  await page.getByRole('button', { name: 'Luk', exact: true }).click();
  await page.getByRole('navigation').getByRole('button', { name: /Historik/ }).click();
  await expect(page.getByRole('button', { name: /^Træning / }).first()).not.toContainText('📍');
});

test('øvelser stedet mangler udstyr til er grå, sidst og kan stadig tilføjes (#505)', async ({ page }) => {
  await addHome(page);
  const home = page.getByRole('region', { name: 'Træningssted Hjemme' });
  const missing = home.getByRole('group', { name: 'Udstyr der mangler' });
  await missing.getByRole('button', { name: 'Kabel' }).click();
  await missing.getByRole('button', { name: 'Maskine' }).click();

  await page.getByRole('navigation').getByRole('button', { name: /Træning/ }).click();
  await page.getByLabel('Træningssted').selectOption({ label: 'Hjemme' });
  await page.getByRole('button', { name: 'Start tom træning' }).click();
  const workout = page.getByRole('region', { name: 'Aktiv træning' });
  await workout.getByRole('button', { name: '+ Tilføj øvelser' }).click();
  const add = page.getByRole('dialog', { name: 'Tilføj øvelser' });
  await add.getByRole('button', { name: 'Bryst', exact: true }).click();

  const rows = add.getByRole('list', { name: 'Alle øvelser' }).getByRole('button');
  const fly = rows.filter({ hasText: /^Kabel flyes\s*Bryst/ });
  await expect(fly).toContainText('Ikke i Hjemme');
  await expect(fly).toHaveClass(/gym-lacks/);
  await expect(rows.filter({ hasText: 'Bænkpres' }).first()).not.toContainText('Ikke i');
  // Alle tilgængelige øvelser står over dem, stedet mangler udstyr til
  const texts = await rows.allInnerTexts();
  const firstLacking = texts.findIndex((t) => t.includes('Ikke i Hjemme'));
  expect(firstLacking).toBeGreaterThan(0);
  expect(texts.slice(firstLacking).every((t) => t.includes('Ikke i Hjemme'))).toBe(true);
  await fly.scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/gym-lacks.png' });

  await fly.click();
  await add.getByRole('button', { name: 'Tilføj (1)' }).click();
  await expect(workout.getByRole('article', { name: 'Kabel flyes' })).toBeVisible();
});
