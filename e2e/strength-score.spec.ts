import { expect, test, type Page } from '@playwright/test';

async function logBigThree(page: Page) {
  await page.getByRole('navigation').getByRole('button', { name: /Træning/ }).click();
  await page.getByRole('button', { name: 'Start tom træning' }).click();
  const workout = page.getByRole('region', { name: 'Aktiv træning' });
  const lifts: [string, RegExp, string, string][] = [
    ['squat', /^Squat/, '140', '5'],
    ['bænkpres', /^Bænkpres/, '100', '5'],
    ['dødløft', /^Dødløft/, '180', '5'],
  ];
  for (const [search, name] of lifts) {
    await workout.getByRole('button', { name: '+ Tilføj øvelser' }).click();
    const picker = page.getByRole('dialog', { name: 'Tilføj øvelser' });
    await picker.getByPlaceholder('Søg efter øvelse').fill(search);
    await picker.getByRole('button', { name }).first().click();
    await picker.getByRole('button', { name: 'Tilføj (1)' }).click();
  }
  const cards = workout.getByRole('article');
  for (let i = 0; i < lifts.length; i++) {
    const card = cards.nth(i);
    await card.getByLabel('Vægt sæt 1').fill(lifts[i][2]);
    await card.getByLabel('Reps sæt 1').fill(lifts[i][3]);
    await card.getByRole('button', { name: 'Udført sæt 1' }).click();
  }
  await workout.getByRole('button', { name: 'Afslut' }).click();
  await workout.getByRole('button', { name: 'Bekræft' }).click();
  await page.getByRole('button', { name: 'Luk', exact: true }).click();
}

test('Styrkescore i Profil: siger hvad der mangler, og viser DOTS-point efter løft og kropsvægt (#604)', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('./');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.getByRole('navigation').getByRole('button', { name: /Profil/ }).click();

  let card = page.getByRole('region', { name: 'Styrkescore' });
  await expect(card).toContainText('Log et sæt squat, bænkpres og dødløft og din kropsvægt for at se din score.');
  await expect(card).toContainText('Vælg formel');
  const formula = card.getByRole('group', { name: 'Formel' });
  await formula.getByRole('button', { name: 'Mand' }).click();
  await expect(formula.getByRole('button', { name: 'Mand' })).toHaveAttribute('aria-pressed', 'true');
  await expect(card).not.toContainText('Vælg formel');

  await logBigThree(page);
  await page.getByRole('navigation').getByRole('button', { name: /Profil/ }).click();
  card = page.getByRole('region', { name: 'Styrkescore' });
  await expect(card).toContainText('Log din kropsvægt for at se din score.');

  const body = page.getByRole('region', { name: 'Kropsmål' });
  await body.getByLabel('Vægt (kg)', { exact: true }).fill('80');
  await body.getByRole('button', { name: 'Gem måling' }).click();

  // e1RM: 140×5 ≈ 163,3 + 100×5 ≈ 116,7 + 180×5 = 210 → total 490 kg ved 80 kg
  await expect(card.getByTestId('strength-score')).toHaveText(/^\d{3},\d$/);
  await expect(card).toContainText('Total 490 kg');
  await expect(card).toContainText('ved 80 kg kropsvægt');
  const male = Number((await card.getByTestId('strength-score').textContent())!.replace(',', '.'));
  expect(male).toBeGreaterThan(300);

  // Formlen kan skiftes bagefter
  await card.getByRole('group', { name: 'Formel' }).getByRole('button', { name: 'Kvinde' }).click();
  await expect(card.getByTestId('strength-score')).not.toHaveText(String(male).replace('.', ','));
  await card.getByRole('group', { name: 'Formel' }).getByRole('button', { name: 'Mand' }).click();

  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await card.scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/strength-score.png' });
});
