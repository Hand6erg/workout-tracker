import { expect, test, type Page } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
});

const bench = (page: Page) => page.getByRole('article', { name: 'Bænkpres', exact: true });

async function benchSet(page: Page, n: number, weight: string, reps: string) {
  await bench(page).getByLabel(`Vægt sæt ${n}`).fill(weight);
  await bench(page).getByLabel(`Reps sæt ${n}`).fill(reps);
  await bench(page).getByRole('button', { name: `Udført sæt ${n}` }).click();
}

/** To Push-træninger med bænkpres omkring 80 kg */
async function twoBenchWorkouts(page: Page) {
  for (const w of ['80', '82,5']) {
    await page.getByRole('button', { name: 'Start Push' }).click();
    for (const n of [1, 2, 3]) await benchSet(page, n, w, '5');
    await page.getByRole('button', { name: 'Afslut' }).click();
    await page.getByRole('button', { name: 'Bekræft' }).click();
    await page.getByRole('button', { name: 'Luk', exact: true }).click();
  }
  await page.getByRole('button', { name: 'Start Push' }).click();
}

test('"Mente du 80 kg?" efter et 800 kg-sæt, og "Ret til 80 kg" retter feltet (#444)', async ({ page }) => {
  await twoBenchWorkouts(page);
  await benchSet(page, 1, '800', '5');
  const hint = bench(page).getByText('Mente du 80 kg?');
  await expect(hint).toBeVisible();
  await hint.scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/typo-hint.png' });

  await bench(page).getByRole('button', { name: 'Ret til 80 kg' }).click();
  await expect(bench(page).getByLabel('Vægt sæt 1')).toHaveValue('80');
  await expect(bench(page).getByText(/Mente du/)).toHaveCount(0);
});

test('"Det er rigtigt" skjuler hintet, også efter genindlæsning (#444)', async ({ page }) => {
  await twoBenchWorkouts(page);
  await benchSet(page, 1, '800', '5');
  await expect(bench(page).getByText('Mente du 80 kg?')).toBeVisible();
  await bench(page).getByRole('button', { name: 'Det er rigtigt' }).click();
  await expect(bench(page).getByText(/Mente du/)).toHaveCount(0);

  await page.reload();
  await expect(bench(page).getByLabel('Vægt sæt 1')).toHaveValue('800');
  await expect(bench(page).getByText(/Mente du/)).toHaveCount(0);
});

async function finish(page: Page) {
  await page.getByRole('button', { name: 'Afslut' }).click();
  await page.getByRole('button', { name: 'Bekræft' }).click();
  await page.getByRole('button', { name: 'Luk', exact: true }).click();
}

async function openTypoCheck(page: Page) {
  await page.getByRole('navigation').getByRole('button', { name: 'Profil' }).click();
  await page.getByRole('button', { name: 'Tjek for tastefejl' }).click();
  return page.getByRole('dialog', { name: 'Tjek for tastefejl' });
}

test('"Tjek for tastefejl" i Profil: "Ret til 80 kg" retter et gammelt sæt i Historik (#445)', async ({ page }) => {
  await twoBenchWorkouts(page);
  await benchSet(page, 1, '800', '5');
  await finish(page);

  const sheet = await openTypoCheck(page);
  const row = sheet.getByRole('listitem', { name: 'Bænkpres: 800 kg × 5' });
  await expect(row).toBeVisible();
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'test-results/typo-check-list.png' });
  await row.getByRole('button', { name: 'Ret til 80 kg' }).click();
  await expect(sheet.getByText('Ingen mistænkelige sæt 👍')).toBeVisible();
  await sheet.getByRole('button', { name: 'Luk' }).click();

  await page.getByRole('navigation').getByRole('button', { name: 'Historik' }).click();
  await expect(page.getByRole('main')).not.toContainText('800 kg');
  await expect(page.getByRole('main')).toContainText('80 kg');
});

test('"Det er rigtigt" fjerner rækken, også efter genindlæsning (#445)', async ({ page }) => {
  await twoBenchWorkouts(page);
  await benchSet(page, 1, '800', '5');
  await finish(page);

  let sheet = await openTypoCheck(page);
  await sheet.getByRole('button', { name: 'Det er rigtigt' }).click();
  await expect(sheet.getByText('Ingen mistænkelige sæt 👍')).toBeVisible();

  await page.reload();
  sheet = await openTypoCheck(page);
  await expect(sheet.getByText('Ingen mistænkelige sæt 👍')).toBeVisible();
  await expect(sheet.getByRole('listitem')).toHaveCount(0);
});

test('uden mistænkelige sæt vises "Ingen mistænkelige sæt 👍" (#445)', async ({ page }) => {
  const sheet = await openTypoCheck(page);
  await expect(sheet.getByText('Ingen mistænkelige sæt 👍')).toBeVisible();
});
