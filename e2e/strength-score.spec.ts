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

async function seed(page: Page, weeksAgo: number[]) {
  await page.evaluate((weeks) => {
    const key = Object.keys(localStorage).find((k) => k.startsWith('loeft-state'))!;
    const s = JSON.parse(localStorage.getItem(key)!);
    const DAY = 86_400_000;
    const now = Date.now();
    s.strengthFormula = 'male';
    s.history = weeks.map((w, i) => {
      const at = now - w * 7 * DAY - DAY;
      const add = (weeks[0] - w) * 2.5; // lidt tungere hver uge
      return {
        id: `w${i}`,
        name: 'Træning',
        startedAt: at,
        finishedAt: at + 3_600_000,
        exercises: (
          [
            ['squat', 120 + add],
            ['bench', 85 + add],
            ['deadlift', 150 + add],
          ] as [string, number][]
        ).map(([exerciseId, weight], j) => ({
          id: `e${i}-${j}`,
          exerciseId,
          sets: [{ id: `s${i}-${j}`, weight: String(weight), reps: '5', rpe: '', done: true }],
        })),
      };
    });
    s.bodyLog = weeks.map((w, i) => ({ id: `b${i}`, date: now - w * 7 * DAY - DAY, weight: 82 }));
    localStorage.setItem(key, JSON.stringify(s));
  }, weeksAgo);
  await page.reload();
  await page.getByRole('navigation').getByRole('button', { name: /Profil/ }).click();
}

test.describe('udvikling over 3 måneder (#605)', () => {
  test.beforeEach(async ({ page }) => {
    await page.clock.install({ time: new Date('2026-11-20T12:00:00') });
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto('./');
    await page.evaluate(() => localStorage.clear());
    await page.reload();
  });

  test('flere uger med løft og kropsvægt giver "+… point siden …" og en linje', async ({ page }) => {
    await seed(page, [10, 7, 4, 1]);
    const card = page.getByRole('region', { name: 'Styrkescore' });
    await expect(card.getByTestId('strength-change')).toHaveText(/^\+\d+(,\d)? point siden september$/);
    await expect(card.getByTestId('strength-change')).toHaveClass(/up/);
    await expect(card.getByRole('img', { name: 'Styrkescore pr. uge de sidste 3 måneder' })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    await card.scrollIntoViewIfNeeded();
    await page.screenshot({ path: 'test-results/strength-score-trend.png' });
  });

  test('kun én uges data: ingen ændring og ingen linje', async ({ page }) => {
    await seed(page, [0]);
    const card = page.getByRole('region', { name: 'Styrkescore' });
    await expect(card.getByTestId('strength-score')).toBeVisible();
    await expect(card.getByTestId('strength-change')).toHaveCount(0);
    await expect(card.getByRole('img', { name: /Styrkescore pr. uge/ })).toHaveCount(0);
  });
});
