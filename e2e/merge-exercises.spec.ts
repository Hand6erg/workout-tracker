import { expect, test } from '@playwright/test';

const KEY = 'loeft-state-v1';

test.beforeEach(async ({ page }) => {
  await page.goto('./');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.getByRole('navigation').getByRole('button', { name: /Øvelser/ }).click();
});

test('merge an own exercise "Bench" into Bænkpres – the set moves and "Bench" is gone (#582)', async ({ page }) => {
  await page.getByRole('button', { name: '+ Ny' }).click();
  const dialog = page.getByRole('dialog', { name: 'Ny øvelse' });
  await dialog.getByLabel('Navn').fill('Bench');
  await dialog.getByRole('button', { name: 'Gem øvelse' }).click();

  // A finished workout with one set of "Bench"
  await page.evaluate((key) => {
    const s = JSON.parse(localStorage.getItem(key)!);
    const own = s.exercises.find((e: { name: string }) => e.name === 'Bench');
    const start = new Date(2026, 10, 3, 17).getTime();
    s.history = [
      {
        id: 'w1',
        name: 'Bryst',
        startedAt: start,
        finishedAt: start + 3_600_000,
        exercises: [{ id: 'we1', exerciseId: own.id, sets: [{ id: 's1', weight: '87,5', reps: '5', rpe: '', done: true }] }],
      },
    ];
    localStorage.setItem(key, JSON.stringify(s));
  }, KEY);
  await page.reload();
  await page.getByRole('navigation').getByRole('button', { name: /Øvelser/ }).click();

  await page.getByRole('button', { name: /^Bench/ }).click();
  await page.getByRole('dialog', { name: 'Bench' }).getByRole('button', { name: 'Slå sammen med …' }).click();
  const picker = page.getByRole('dialog', { name: 'Slå Bench sammen med …' });
  await picker.getByLabel('Søg øvelse').fill('bænk');
  await picker.getByRole('button', { name: /^Bænkpres/ }).click();

  const preview = page.getByRole('dialog', { name: 'Slå sammen' });
  await expect(preview).toContainText('1 træning flyttes til Bænkpres.');
  await expect(preview).toContainText("Øvelsen 'Bench' slettes.");
  await page.screenshot({ path: 'test-results/merge-preview.png' });
  await preview.getByRole('button', { name: 'Slå sammen' }).click();
  await preview.getByRole('button', { name: 'Tryk igen for at slå sammen' }).click();

  const bench = page.getByRole('dialog', { name: 'Bænkpres' });
  await expect(bench).toContainText('87,5 kg × 5');
  await bench.getByRole('button', { name: 'Luk' }).click();
  await page.getByPlaceholder(/Søg/).first().fill('bench');
  // Bænkpres øverst (via det engelske navn, #611) – den egne "Bench" er væk
  await expect(page.locator('.fav-row').first()).toContainText('Bænkpres');
  await expect(page.getByRole('button', { name: /^Bench/ })).toHaveCount(0);

  await page.reload();
  await page.getByRole('navigation').getByRole('button', { name: /Øvelser/ }).click();
  await expect(page.getByRole('button', { name: /^Bench/ })).toHaveCount(0);
});

test('a built-in exercise has no "Slå sammen med …" (#582)', async ({ page }) => {
  await page.getByRole('button', { name: /^Squat/ }).click();
  const detail = page.getByRole('dialog', { name: 'Squat' });
  await expect(detail).toContainText('Primær: Ben');
  await expect(detail.getByRole('button', { name: 'Slå sammen med …' })).toHaveCount(0);
});

async function addOwn(page: import('@playwright/test').Page, name: string) {
  await page.getByRole('button', { name: '+ Ny' }).click();
  const dialog = page.getByRole('dialog', { name: 'Ny øvelse' });
  await dialog.getByLabel('Navn').fill(name);
  await dialog.getByRole('button', { name: 'Gem øvelse' }).click();
}

test('"Mulig dublet" hint merges "bænkpres " into Bænkpres (#583)', async ({ page }) => {
  await expect(page.getByRole('region', { name: 'Mulig dublet' })).toHaveCount(0);
  await addOwn(page, 'bænkpres ');
  const dialog = page.getByRole('dialog');
  if (await dialog.count()) await dialog.getByRole('button', { name: 'Luk' }).click();
  const hint = page.getByRole('region', { name: 'Mulig dublet' });
  await expect(hint).toContainText("ligner 'Bænkpres'");
  await page.screenshot({ path: 'test-results/duplicate-hint.png' });
  await hint.getByRole('button', { name: 'Slå sammen' }).click();
  const preview = page.getByRole('dialog', { name: 'Slå sammen' });
  await expect(preview).toContainText('→ Bænkpres');
  await preview.getByRole('button', { name: 'Slå sammen' }).click();
  await preview.getByRole('button', { name: 'Tryk igen for at slå sammen' }).click();
  await expect(hint).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Bænkpres/ })).toHaveCount(1);
});

test('"Det er to forskellige" hides the hint for good (#583)', async ({ page }) => {
  await addOwn(page, 'Bench press');
  const dialog = page.getByRole('dialog');
  if (await dialog.count()) await dialog.getByRole('button', { name: 'Luk' }).click();
  const hint = page.getByRole('region', { name: 'Mulig dublet' });
  await expect(hint).toContainText("'Bench press' ligner 'Bænkpres'");
  await hint.getByRole('button', { name: 'Det er to forskellige' }).click();
  await expect(hint).toHaveCount(0);
  await page.reload();
  await page.getByRole('navigation').getByRole('button', { name: /Øvelser/ }).click();
  await expect(page.getByRole('button', { name: /^Bench press/ })).toBeVisible();
  await expect(hint).toHaveCount(0);
});
