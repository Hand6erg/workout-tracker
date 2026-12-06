import { expect, test } from '@playwright/test';

test('1RM-beregner i Profil: 90 × 6 giver estimat og rep-tabel, og skifter til lb (#548)', async ({ page }) => {
  await page.goto('./');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.getByRole('navigation').getByRole('button', { name: /Profil/ }).click();

  let calc = page.getByRole('region', { name: '1RM-beregner' });
  await calc.getByRole('button', { name: /1RM-beregner/ }).click();
  await expect(calc).toContainText('Skriv en vægt og 1–20 reps');
  await calc.getByLabel('Vægt (kg)').fill('90');
  await calc.getByLabel('Reps').fill('6');
  await expect(calc).toContainText('Estimeret 1RM: 108 kg');
  const table = calc.getByRole('list', { name: 'Rep-tabel' });
  await expect(table.getByRole('listitem')).toHaveCount(6);
  await expect(table.getByRole('listitem').first()).toContainText('1 rep');
  await expect(table).toContainText('12 reps');
  await expect(calc).toContainText('Et estimat');

  // Ugyldigt input giver en hint i stedet for tal
  await calc.getByLabel('Reps').fill('30');
  await expect(calc).toContainText('Skriv en vægt og 1–20 reps');
  await calc.getByLabel('Reps').fill('6');
  await calc.scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/one-rm-calc.png' });

  // Skift til lb – tallene skifter enhed, og sidste indtastning huskes
  await page.getByRole('group', { name: 'Enhed' }).getByRole('button', { name: 'lb' }).click();
  calc = page.getByRole('region', { name: '1RM-beregner' });
  await expect(calc.getByLabel('Vægt (lb)')).toHaveValue('198,4');
  await expect(calc).toContainText(/Estimeret 1RM: [\d,.]+ lb/);
  await expect(calc.getByRole('list', { name: 'Rep-tabel' })).toContainText('lb');
  await expect(calc.getByRole('list', { name: 'Rep-tabel' })).not.toContainText('kg');

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test('"Beregn 1RM" på øvelsessiden åbner beregneren med seneste sæt (#548)', async ({ page }) => {
  await page.goto('./');
  await page.evaluate(() => localStorage.clear());
  await page.reload();

  await page.getByRole('navigation').getByRole('button', { name: /Træning/ }).click();
  await page.getByRole('button', { name: 'Start tom træning' }).click();
  const workout = page.getByRole('region', { name: 'Aktiv træning' });
  await workout.getByRole('button', { name: '+ Tilføj øvelser' }).click();
  const picker = page.getByRole('dialog', { name: 'Tilføj øvelser' });
  await picker.getByPlaceholder('Søg efter øvelse').fill('bænk');
  await picker.getByRole('button', { name: /^Bænkpres/ }).click();
  await picker.getByRole('button', { name: 'Tilføj (1)' }).click();
  const bench = workout.getByRole('article', { name: 'Bænkpres' });
  await bench.getByLabel('Vægt sæt 1').fill('100');
  await bench.getByLabel('Reps sæt 1').fill('5');
  await bench.getByRole('button', { name: 'Udført sæt 1' }).click();
  await workout.getByRole('button', { name: 'Afslut' }).click();
  await workout.getByRole('button', { name: 'Bekræft' }).click();
  await page.getByRole('button', { name: 'Luk', exact: true }).click();

  await page.getByRole('navigation').getByRole('button', { name: /Øvelser/ }).click();
  await page.getByRole('button', { name: /^Bænkpres/ }).first().click();
  await page.getByRole('dialog', { name: 'Bænkpres' }).getByRole('button', { name: /Beregn 1RM/ }).click();
  const calc = page.getByRole('dialog', { name: '1RM-beregner' });
  await expect(calc.getByLabel('Vægt (kg)')).toHaveValue('100');
  await expect(calc.getByLabel('Reps')).toHaveValue('5');
  await expect(calc).toContainText('Estimeret 1RM: 116,7 kg');
  await page.waitForTimeout(400); // vent på at arket er gledet på plads
  await page.screenshot({ path: 'test-results/one-rm-calc-exercise.png' });
  await calc.getByRole('button', { name: 'Luk' }).click();
  await expect(calc).toHaveCount(0);
  await expect(page.getByRole('dialog', { name: 'Bænkpres' })).toBeVisible();
});
