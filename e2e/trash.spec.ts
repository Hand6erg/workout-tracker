import { expect, test, type Page } from '@playwright/test';
import { seedState } from './seed';

test.beforeEach(async ({ page }) => {
  await seedState(page, null);
  await page.goto('/');
});

async function pushWorkout(page: Page) {
  await page.getByRole('button', { name: 'Start Push' }).click();
  const bench = page.getByRole('article', { name: 'Bænkpres', exact: true });
  await bench.getByLabel('Vægt sæt 1').fill('70');
  await bench.getByLabel('Reps sæt 1').fill('5');
  await bench.getByRole('button', { name: 'Udført sæt 1' }).click();
  await page.getByRole('button', { name: 'Afslut' }).click();
  await page.getByRole('button', { name: 'Bekræft' }).click();
  await page.getByRole('region', { name: 'Opsummering' }).getByRole('button', { name: 'Luk' }).click();
}

async function deleteFromHistory(page: Page) {
  await page.getByRole('navigation').getByRole('button', { name: /Historik/ }).click();
  await page.getByRole('button', { name: 'Træning Push' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Slet' }).click();
  await dialog.getByRole('button', { name: 'Tryk igen for at bekræfte' }).click();
  await expect(page.getByRole('button', { name: 'Træning Push' })).toHaveCount(0);
}

async function openTrash(page: Page, count: number) {
  await page.getByRole('navigation').getByRole('button', { name: /Profil/ }).click();
  await page.getByRole('button', { name: `Papirkurv (${count})` }).click();
  return page.getByRole('dialog', { name: 'Papirkurv' });
}

test('"Gendan" in Papirkurv brings a deleted workout back to History with its sets (#659)', async ({ page }) => {
  await pushWorkout(page);
  await deleteFromHistory(page);

  const trash = await openTrash(page, 1);
  const row = trash.getByRole('listitem', { name: 'Træning: Push' });
  await expect(row).toContainText('Push · slettet i dag');
  await page.setViewportSize({ width: 360, height: 800 });
  await page.waitForTimeout(600); // let the sheet finish sliding in
  await page.screenshot({ path: 'test-results/trash-list.png' });
  await row.getByRole('button', { name: 'Gendan Træning: Push' }).click();
  await expect(trash.getByText('Papirkurven er tom')).toBeVisible();
  await trash.getByRole('button', { name: 'Luk' }).click();

  await page.getByRole('navigation').getByRole('button', { name: /Historik/ }).click();
  const card = page.getByRole('button', { name: 'Træning Push' });
  await expect(card).toHaveCount(1);
  await card.click();
  await expect(page.getByRole('dialog')).toContainText('70 kg × 5');
});

test('"Slet for altid" removes the row, also after reload (#659)', async ({ page }) => {
  await pushWorkout(page);
  await deleteFromHistory(page);

  const trash = await openTrash(page, 1);
  await trash.getByRole('button', { name: 'Slet for altid: Træning: Push' }).click();
  await trash.getByRole('button', { name: 'Tryk igen for at slette' }).click();
  await expect(trash.getByText('Papirkurven er tom')).toBeVisible();
  await page.screenshot({ path: 'test-results/trash-empty.png' });

  await page.reload();
  await openTrash(page, 0);
  await expect(page.getByRole('dialog', { name: 'Papirkurv' }).getByText('Papirkurven er tom')).toBeVisible();
});

test('the undo bar mentions "papirkurven", and "Tøm papirkurv" empties it for good (#660)', async ({ page }) => {
  const pull = page.getByRole('article', { name: 'Skabelon Pull' });
  await pull.getByRole('button', { name: '✕' }).click();
  await pull.getByRole('button', { name: 'Slet?' }).click();
  const bar = page.getByRole('status', { name: 'Fortryd sletning' });
  await expect(bar).toContainText('Skabelon slettet');
  await expect(bar).toContainText('Ligger i papirkurven i 30 dage');
  await page.setViewportSize({ width: 360, height: 800 });
  await page.screenshot({ path: 'test-results/trash-undo-hint.png' });

  await pushWorkout(page);
  await deleteFromHistory(page);
  const trash = await openTrash(page, 2);
  await expect(trash.getByRole('listitem')).toHaveCount(2);
  await trash.getByRole('button', { name: 'Tøm papirkurv' }).scrollIntoViewIfNeeded();
  await page.waitForTimeout(600); // let the sheet finish sliding in
  await page.screenshot({ path: 'test-results/trash-empty-all.png' });
  await trash.getByRole('button', { name: 'Tøm papirkurv' }).click();
  await trash.getByRole('button', { name: 'Tryk igen for at tømme' }).click();
  await expect(trash.getByText('Papirkurven er tom')).toBeVisible();

  await page.reload();
  await openTrash(page, 0);
  await expect(page.getByRole('dialog', { name: 'Papirkurv' }).getByText('Papirkurven er tom')).toBeVisible();
});
