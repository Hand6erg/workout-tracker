import { expect, test, type Page } from '@playwright/test';
import { seedState } from './seed';

async function openExercise(page: Page, name: string) {
  await page.getByRole('navigation').getByRole('button', { name: /Øvelser/ }).click();
  await page.getByRole('button', { name: new RegExp(`^${name}`) }).first().click();
  return page.getByRole('dialog', { name });
}

test('fastgør Squat på forsiden fra øvelsessiden – huskes efter genindlæsning (#684)', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('./');
  let detail = await openExercise(page, 'Squat');
  await detail.getByRole('button', { name: /Fastgør på forsiden/ }).click();
  await expect(detail.getByRole('button', { name: 'Fjern fra forsiden' })).toBeVisible();
  await page.screenshot({ path: 'test-results/key-lift-pin.png' });

  await page.reload();
  detail = await openExercise(page, 'Squat');
  const unpin = detail.getByRole('button', { name: 'Fjern fra forsiden' });
  await expect(unpin).toBeVisible();
  await unpin.click();
  await expect(detail.getByRole('button', { name: /Fastgør på forsiden/ })).toBeEnabled();
});

test('med 3 fastgjorte løft er knappen slået fra på en 4. øvelse, med en forklaring (#684)', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('./');
  for (const name of ['Squat', 'Bænkpres', 'Dødløft']) {
    const detail = await openExercise(page, name);
    await detail.getByRole('button', { name: /Fastgør på forsiden/ }).click();
    await expect(detail.getByRole('button', { name: 'Fjern fra forsiden' })).toBeVisible();
    await detail.getByRole('button', { name: 'Luk' }).click();
  }
  const detail = await openExercise(page, 'Roning');
  await expect(detail.getByRole('button', { name: /Fastgør på forsiden/ })).toBeDisabled();
  await expect(detail.getByText('Du kan fastgøre op til 3 løft')).toBeVisible();
  await page.screenshot({ path: 'test-results/key-lift-full.png' });
});

test('tidsøvelser har ingen fastgør-knap (#684)', async ({ page }) => {
  await page.goto('./');
  const detail = await openExercise(page, 'Planke');
  await expect(detail.getByRole('heading', { name: 'Planke' })).toBeVisible();
  await expect(detail.getByRole('button', { name: /Fastgør på forsiden/ })).toHaveCount(0);
});

const NOW = new Date('2026-12-12T10:00:00');
const DAY = 86_400_000;
const workout = (id: string, daysAgo: number, sets: [string, string][]) => ({
  id,
  name: 'Styrke',
  startedAt: NOW.getTime() - daysAgo * DAY,
  finishedAt: NOW.getTime() - daysAgo * DAY + 3600 * 1000,
  exercises: sets.map(([exerciseId, weight], i) => ({
    id: `${id}-e${i}`,
    exerciseId,
    sets: [{ id: `${id}-s${i}`, weight, reps: '5', rpe: '', done: true }],
  })),
});

test('fastgjort Squat vises som kort på startskærmen og åbner øvelsessiden (#685)', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.clock.install({ time: NOW });
  await seedState(page, { version: 1, history: [workout('a', 30, [['squat', '100']]), workout('b', 2, [['squat', '110']])] });
  await page.goto('./');
  await expect(page.getByRole('region', { name: 'Nøgleløft' })).toHaveCount(0);

  const detail = await openExercise(page, 'Squat');
  await detail.getByRole('button', { name: /Fastgør på forsiden/ }).click();
  await detail.getByRole('button', { name: 'Luk' }).click();
  await page.getByRole('navigation').getByRole('button', { name: /Træn/ }).first().click();

  const card = page.getByRole('region', { name: 'Nøgleløft' }).getByRole('button', { name: 'Nøgleløft Squat' });
  await expect(card).toContainText('Squat');
  await expect(card).toContainText('128,3 kg');
  await expect(card).toContainText(/▲ \+[\d,]+ kg siden november/);
  await card.click();
  await expect(page.getByRole('dialog', { name: 'Squat' })).toBeVisible();
});

test('tre nøgleløft på startskærmen, også et uden sæt – intet flyder ud over kanten (#685)', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.clock.install({ time: NOW });
  await seedState(page, {
    version: 1,
    keyLifts: ['squat', 'bench', 'deadlift'],
    history: [
      workout('a', 60, [['squat', '100'], ['bench', '90']]),
      workout('b', 45, [['squat', '105'], ['bench', '80']]),
      workout('c', 30, [['squat', '107,5'], ['bench', '80']]),
      workout('d', 16, [['squat', '110'], ['bench', '77,5']]),
      workout('e', 2, [['squat', '112,5'], ['bench', '75']]),
    ],
  });
  await page.goto('./');
  const region = page.getByRole('region', { name: 'Nøgleløft' });
  await expect(region.getByRole('button')).toHaveCount(3);
  await expect(region.getByRole('button', { name: 'Nøgleløft Dødløft' })).toContainText('Ingen sæt endnu');
  await expect(region.getByRole('button', { name: 'Nøgleløft Bænkpres' })).toContainText('▼');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await region.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await page.screenshot({ path: 'test-results/key-lift-cards.png' });
});
