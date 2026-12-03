import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
});

test('vælg "Pause" på Bænkpres → Historik viser "Bænkpres · Pause", og "Gentag" beholder varianten (#480)', async ({ page }) => {
  await page.getByRole('button', { name: 'Start tom træning' }).click();
  const workout = page.getByRole('region', { name: 'Aktiv træning' });
  await workout.getByRole('button', { name: '+ Tilføj øvelser' }).click();
  const picker = page.getByRole('dialog', { name: 'Tilføj øvelser' });
  await picker.getByPlaceholder('Søg efter øvelse').fill('bænk');
  await picker.getByRole('button', { name: /^Bænkpres/ }).click();
  await picker.getByRole('button', { name: 'Tilføj (1)' }).click();

  const bench = workout.getByRole('article', { name: 'Bænkpres' });
  await bench.getByRole('button', { name: 'Variant for Bænkpres' }).click();
  const sheet = page.getByRole('dialog', { name: 'Variant: Bænkpres' });
  await expect(sheet.getByRole('button', { name: 'Smalt greb' })).toBeVisible();
  await expect(sheet.getByRole('button', { name: /Ingen variation/ })).toBeVisible();
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'test-results/variation-sheet.png' });
  await sheet.getByRole('button', { name: 'Pause', exact: true }).click();
  await expect(sheet).toHaveCount(0);
  await expect(bench.getByRole('heading')).toHaveText(/Bænkpres\s*· Pause/);
  await expect(bench.getByRole('button', { name: 'Variant for Bænkpres: Pause' })).toBeVisible();
  await page.screenshot({ path: 'test-results/variation-card.png' });

  await bench.getByLabel('Vægt sæt 1').fill('80');
  await bench.getByLabel('Reps sæt 1').fill('5');
  await bench.getByRole('button', { name: 'Udført sæt 1' }).click();
  await workout.getByRole('button', { name: 'Afslut' }).click();
  await workout.getByRole('button', { name: 'Bekræft' }).click();
  await page.getByRole('button', { name: 'Luk', exact: true }).click();

  await page.getByRole('button', { name: 'Historik' }).click();
  const card = page.getByRole('button', { name: /^Træning / }).first();
  await expect(card).toContainText('Bænkpres · Pause');
  await card.click();
  const detail = page.getByRole('dialog');
  await expect(detail.getByRole('heading', { name: 'Bænkpres · Pause' })).toBeVisible();
  await page.waitForTimeout(400);
  await detail.getByRole('button', { name: 'Gentag' }).click();

  const again = page.getByRole('region', { name: 'Aktiv træning' });
  await expect(again.getByRole('button', { name: 'Variant for Bænkpres: Pause' })).toBeVisible();

  // "Ingen variation" fjerner varianten igen
  await again.getByRole('button', { name: 'Variant for Bænkpres: Pause' }).click();
  await page.getByRole('dialog', { name: 'Variant: Bænkpres' }).getByRole('button', { name: /Ingen variation/ }).click();
  await expect(again.getByRole('button', { name: 'Variant for Bænkpres', exact: true })).toBeVisible();
});

test('egen variant skrevet i feltet bruges og foreslås næste gang (#480)', async ({ page }) => {
  await page.getByRole('button', { name: 'Start tom træning' }).click();
  const workout = page.getByRole('region', { name: 'Aktiv træning' });
  await workout.getByRole('button', { name: '+ Tilføj øvelser' }).click();
  const picker = page.getByRole('dialog', { name: 'Tilføj øvelser' });
  await picker.getByPlaceholder('Søg efter øvelse').fill('bænk');
  await picker.getByRole('button', { name: /^Bænkpres/ }).click();
  await picker.getByRole('button', { name: 'Tilføj (1)' }).click();
  const bench = workout.getByRole('article', { name: 'Bænkpres' });
  await bench.getByRole('button', { name: 'Variant for Bænkpres' }).click();
  const sheet = page.getByRole('dialog', { name: 'Variant: Bænkpres' });
  await sheet.getByLabel('Egen variant').fill('  Fødder oppe ');
  await sheet.getByRole('button', { name: 'Brug' }).click();
  await expect(bench.getByRole('button', { name: 'Variant for Bænkpres: Fødder oppe' })).toBeVisible();
});
