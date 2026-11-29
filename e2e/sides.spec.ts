import { expect, test, type Page } from '@playwright/test';

async function startWith(page: Page, search: string, name: RegExp) {
  await page.getByRole('navigation').getByRole('button', { name: /Træning/ }).click();
  await page.getByRole('button', { name: 'Start tom træning' }).click();
  const workout = page.getByRole('region', { name: 'Aktiv træning' });
  await workout.getByRole('button', { name: '+ Tilføj øvelser' }).click();
  const picker = page.getByRole('dialog', { name: 'Tilføj øvelser' });
  await picker.getByPlaceholder('Søg efter øvelse').fill(search);
  await picker.getByRole('button', { name }).first().click();
  await picker.getByRole('button', { name: 'Tilføj (1)' }).click();
  return workout;
}

test('"Én side ad gangen" giver V/H-felter, og Historik viser 10/8 med 18 reps i volumen (#396)', async ({ page }) => {
  await page.goto('./');
  await page.evaluate(() => localStorage.clear());
  await page.reload();

  // Slå "Én side ad gangen" til for Bænkpres på øvelsessiden
  await page.getByRole('navigation').getByRole('button', { name: /Øvelser/ }).click();
  await page.getByPlaceholder(/Søg/).fill('Bænkpres');
  await page.getByRole('button', { name: /^Bænkpres/ }).first().click();
  const detail = page.getByRole('dialog', { name: 'Bænkpres' });
  const toggle = detail.getByRole('checkbox', { name: /Én side ad gangen/ });
  await expect(toggle).not.toBeChecked();
  await toggle.check();
  await detail.getByRole('button', { name: 'Luk' }).first().click();

  const workout = await startWith(page, 'bænk', /^Bænkpres/);
  const card = workout.getByRole('article', { name: 'Bænkpres', exact: true });
  await expect(card.getByLabel('Reps sæt 1', { exact: true })).toHaveCount(0);
  await card.getByLabel('Vægt sæt 1').fill('20');
  // V kopieres til H, indtil H ændres
  await card.getByLabel('Reps venstre sæt 1').fill('10');
  await expect(card.getByLabel('Reps højre sæt 1')).toHaveValue('10');
  await card.getByLabel('Reps højre sæt 1').fill('8');
  await card.getByRole('button', { name: 'Udført sæt 1' }).click();

  await page.setViewportSize({ width: 360, height: 800 });
  await card.scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/sides-fields.png' });

  await workout.getByRole('button', { name: 'Afslut' }).click();
  await workout.getByRole('button', { name: 'Bekræft' }).click();
  await page.getByRole('button', { name: 'Luk', exact: true }).click();

  await page.getByRole('navigation').getByRole('button', { name: /Historik/ }).click();
  // 20 kg × (10 + 8) = 360 kg
  await expect(page.getByText('360 kg').first()).toBeVisible();
  await page.getByRole('button', { name: /^Træning / }).first().click();
  await expect(page.getByRole('listitem').filter({ hasText: '20 kg × 10/8 (V/H)' })).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Luk' }).click();

  // Næste gang viser "Forrige" 20×10/8
  await page.getByRole('navigation').getByRole('button', { name: /Træning/ }).click();
  const w2 = await startWith(page, 'bænk', /^Bænkpres/);
  await expect(w2.getByRole('article', { name: 'Bænkpres', exact: true })).toContainText('20×10/8');
});

test('en almindelig øvelse har stadig ét reps-felt (#396)', async ({ page }) => {
  await page.goto('./');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  const workout = await startWith(page, 'squat', /^Squat/);
  const card = workout.getByRole('article', { name: 'Squat', exact: true });
  await expect(card.getByLabel('Reps sæt 1')).toBeVisible();
  await expect(card.getByLabel('Reps venstre sæt 1')).toHaveCount(0);
});
