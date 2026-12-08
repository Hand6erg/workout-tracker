import { expect, test, type Page } from '@playwright/test';

const KEY = 'loeft-state-v1';

/** Two finished Push workouts: Nov 3 (bench 80 × 5, dips) and Nov 10 (bench 85 × 5, squat) */
async function seed(page: Page) {
  await page.goto('./');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  // Wait until the app has saved its fresh state, so the seed isn't overwritten
  await page.waitForFunction((key) => localStorage.getItem(key) !== null, KEY);
  await page.evaluate((key) => {
    const set = (id: string, weight: string, reps: string) => ({ id, weight, reps, rpe: '', done: true });
    const day = (d: number) => new Date(2026, 10, d, 17).getTime();
    const w = (id: string, d: number, exercises: unknown[]) => ({
      id,
      name: 'Push',
      templateId: 't-push',
      startedAt: day(d),
      finishedAt: day(d) + 3_600_000,
      exercises,
    });
    const state = JSON.parse(localStorage.getItem(key)!);
    state.history = [
        w('w2', 10, [
          { id: 'e3', exerciseId: 'bench', sets: [set('a', '85', '5'), set('b', '85', '5')] },
          { id: 'e4', exerciseId: 'squat', sets: [set('c', '100', '5')] },
        ]),
        w('w1', 3, [
          { id: 'e1', exerciseId: 'bench', sets: [set('d', '80', '5'), set('e', '80', '5')] },
          { id: 'e2', exerciseId: 'dips', sets: [set('f', '', '10')] },
        ]),
        { ...w('w0', 1, [{ id: 'e5', exerciseId: 'bench', sets: [set('g', '90', '5')] }]), name: 'Tom træning', templateId: undefined },
    ];
    localStorage.setItem(key, JSON.stringify(state));
  }, KEY);
  await page.reload();
  await page.getByRole('navigation').getByRole('button', { name: /Historik/ }).click();
}

test('"Sammenlign" shows both dates, a green ▲ on Bænkpres and the volume change (#589)', async ({ page }) => {
  await seed(page);
  await page.getByRole('button', { name: 'Træning Push' }).first().click();
  await page.getByRole('dialog', { name: 'Push' }).getByRole('button', { name: /Sammenlign/ }).click();

  const sheet = page.getByRole('dialog', { name: 'Sammenlign træninger' });
  await expect(sheet).toContainText('10. nov. 2026');
  await expect(sheet).toContainText('3. nov. 2026');
  const bench = sheet.getByRole('region', { name: 'Bænkpres' });
  await expect(bench.getByRole('img', { name: 'op' })).toHaveCount(3); // best set, volume, 1RM
  await expect(bench).toContainText('85 kg × 5');
  // Bench volume 850 vs 800; dips (only Nov 3) count body weight, so the total change is a real %
  await expect(sheet.getByRole('table', { name: 'Totaler' })).toContainText(/Volumen.*[+−]\d+ %/);
  await expect(sheet.getByRole('region', { name: 'Kun i 10. nov. 2026' })).toContainText('Squat');
  await expect(sheet.getByRole('region', { name: 'Kun i 3. nov. 2026' })).toContainText('Dips');
  await page.screenshot({ path: 'test-results/compare-sheet.png' });
  await page.evaluate(() => (document.documentElement.dataset.theme = 'light'));
  await page.screenshot({ path: 'test-results/compare-sheet-light.png' });
});

test('the first Push has no previous one, so "Sammenlign" opens straight on the picker (#589, #590)', async ({ page }) => {
  await seed(page);
  await page.getByRole('button', { name: 'Træning Push' }).nth(1).click();
  const detail = page.getByRole('dialog', { name: 'Push' });
  await expect(detail).toContainText('3. november 2026');
  // Only the "Sammenlign" with a same-template match is gone; it now opens straight on the picker (#590)
  await detail.getByRole('button', { name: /Sammenlign/ }).click();
  await expect(page.getByRole('dialog', { name: 'Vælg en træning' })).toBeVisible();
});

test('pick an older workout from the list, and "Byt om" flips the arrows (#590)', async ({ page }) => {
  await seed(page);
  await page.getByRole('button', { name: 'Træning Push' }).first().click();
  await page.getByRole('dialog', { name: 'Push' }).getByRole('button', { name: /Sammenlign/ }).click();
  const sheet = page.getByRole('dialog', { name: 'Sammenlign træninger' });
  await sheet.getByRole('button', { name: 'Vælg en anden træning' }).click();

  const picker = page.getByRole('dialog', { name: 'Vælg en træning' });
  const rows = picker.getByRole('list', { name: 'Træninger' }).getByRole('button');
  await expect(rows).toHaveCount(2);
  await expect(rows.first()).toContainText('Push'); // same template first
  await page.screenshot({ path: 'test-results/compare-picker.png' });
  await rows.filter({ hasText: 'Tom træning' }).click();

  await expect(sheet).toContainText('1. nov. 2026');
  await expect(sheet).not.toContainText('3. nov. 2026');
  const bench = sheet.getByRole('region', { name: 'Bænkpres' });
  await expect(bench).toContainText('90 kg × 5');
  // 85 × 5 today vs 90 × 5 then: best set goes down
  const best = bench.getByRole('row', { name: /Bedste sæt/ });
  await expect(best.getByRole('img', { name: 'ned' })).toBeVisible();

  await sheet.getByRole('button', { name: 'Byt om' }).click();
  await expect(best.getByRole('img', { name: 'op' })).toBeVisible();
  await expect(sheet.locator('.cmp-dates strong').first()).toHaveText('1. nov. 2026');
  await page.screenshot({ path: 'test-results/compare-swapped.png' });
});
