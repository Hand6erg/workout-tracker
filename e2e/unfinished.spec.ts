import { expect, test, type Page } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 11, 5, 18, 40) });
  await page.goto('./');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
});

async function startWithOneSet(page: Page) {
  await page.getByRole('button', { name: 'Start tom træning' }).click();
  const workout = page.getByRole('region', { name: 'Aktiv træning' });
  await workout.getByRole('button', { name: '+ Tilføj øvelser' }).click();
  const picker = page.getByRole('dialog', { name: 'Tilføj øvelser' });
  await picker.getByPlaceholder('Søg efter øvelse').fill('bænk');
  await picker.getByRole('button', { name: /^Bænkpres/ }).click();
  await picker.getByRole('button', { name: 'Tilføj (1)' }).click();
  const bench = workout.getByRole('article', { name: 'Bænkpres', exact: true });
  await bench.getByLabel('Vægt sæt 1').fill('80');
  await bench.getByLabel('Reps sæt 1').fill('5');
  await page.clock.fastForward(2 * 60_000);
  await bench.getByRole('button', { name: 'Udført sæt 1' }).click();
  await page.getByRole('button', { name: 'Spring over' }).click();
  return workout;
}

test('"Glemte du at afslutte?" finishes the workout at the last set (#527)', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const workout = await startWithOneSet(page);
  await expect(page.getByRole('region', { name: 'Glemte du at afslutte?' })).toHaveCount(0);

  await page.clock.fastForward(2 * 3_600_000);
  const card = workout.getByRole('region', { name: 'Glemte du at afslutte?' });
  await expect(card).toBeVisible();
  await expect(card).toContainText('Sidste sæt kl. 18:42');
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  expect(overflow).toBe(false);
  await card.screenshot({ path: 'test-results/unfinished-card.png' });

  // Also on the start screen
  await page.getByRole('button', { name: 'Minimér' }).click();
  const startCard = page.getByRole('main').getByRole('region', { name: 'Glemte du at afslutte?' });
  await expect(startCard).toBeVisible();
  await startCard.getByRole('button', { name: 'Afslut kl. 18:43' }).click();

  // Summary as usual, and History shows a few minutes – not 2 hours
  await expect(page.getByRole('region', { name: 'Aktiv træning' })).toHaveCount(0);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('loeft-state-v1')!).history[0]);
  expect(Math.round((saved.finishedAt - saved.startedAt) / 60_000)).toBe(3);
  await expect(page.getByRole('region', { name: 'Opsummering' })).toContainText('3:00');
  await page.getByRole('button', { name: 'Luk' }).click();
  await page.getByRole('button', { name: 'Historik' }).click();
  await expect(page.getByText('⏱ 3:00')).toBeVisible();
});

test('"Fortsæt træningen" hides the card, also after reload (#527)', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const workout = await startWithOneSet(page);
  await page.clock.fastForward(2 * 3_600_000);
  const card = workout.getByRole('region', { name: 'Glemte du at afslutte?' });
  await card.getByRole('button', { name: 'Fortsæt træningen' }).click();
  await expect(card).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('region', { name: 'Glemte du at afslutte?' })).toHaveCount(0);
});

test('"Ret sluttid" finishes with a typed end time (#527)', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const workout = await startWithOneSet(page);
  await page.clock.fastForward(2 * 3_600_000);
  await workout.getByRole('button', { name: 'Ret sluttid' }).click();
  const dialog = page.getByRole('dialog', { name: 'Afslut træning' });
  await expect(dialog.getByLabel('Sluttid')).toHaveValue('18:43');
  await dialog.getByLabel('Sluttid').fill('19:00');
  await dialog.getByRole('button', { name: 'Afslut træningen' }).click();
  await expect(page.getByRole('region', { name: 'Aktiv træning' })).toHaveCount(0);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('loeft-state-v1')!).history[0]);
  expect(Math.round((saved.finishedAt - saved.startedAt) / 60_000)).toBe(20);
});

test('"Varede den virkelig 9 t?" in History fixes the end time (#528)', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.waitForFunction(() => localStorage.getItem('loeft-state-v1') !== null);
  await page.evaluate(() => {
    const key = 'loeft-state-v1';
    const s = JSON.parse(localStorage.getItem(key)!);
    const start = new Date(2026, 11, 4, 18, 0).getTime();
    const min = 60_000;
    s.history = [
      {
        id: 'w1',
        name: 'Push',
        startedAt: start,
        finishedAt: start + 9 * 60 * min,
        exercises: [
          {
            id: 'we1',
            exerciseId: 'bench',
            sets: [
              { id: 's1', weight: '80', reps: '8', rpe: '', done: true, doneAt: start + 10 * min },
              { id: 's2', weight: '80', reps: '8', rpe: '', done: true, doneAt: start + 40 * min },
            ],
          },
        ],
      },
    ];
    localStorage.setItem(key, JSON.stringify(s));
  });
  await page.reload();
  await page.getByRole('button', { name: 'Historik' }).click();
  await expect(page.getByText('⏱ 9:00:00')).toBeVisible();
  await page.getByRole('button', { name: 'Træning Push' }).click();
  const hint = page.getByRole('group', { name: 'For lang træning' });
  await expect(hint).toContainText('Varede den virkelig 9 t? Sidste sæt kl. 18:40');
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  expect(overflow).toBe(false);
  await hint.screenshot({ path: 'test-results/overlong-hint.png' });
  await hint.getByRole('button', { name: 'Ret til 18:41' }).click();
  await expect(hint).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page.getByText('⏱ 41:00')).toBeVisible();
  await expect(page.getByText('⏱ 9:00:00')).toHaveCount(0);
});
