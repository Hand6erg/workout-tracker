import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('./');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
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
