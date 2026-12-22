import { expect, test } from '@playwright/test';
import { seedState } from './seed';

test.beforeEach(async ({ page }) => {
  await seedState(page, null);
  await page.goto('/');
});

test('vælg "Pause" på Bænkpres → Historik viser "Bænkpres · Pause", og "Gentag" beholder varianten (#480)', async ({ page }) => {
  await page.getByRole('button', { name: 'Start tom træning' }).click();
  const workout = page.getByRole('region', { name: 'Aktiv træning' });
  await workout.getByRole('button', { name: '+ Tilføj øvelser' }).click();
  const picker = page.getByRole('dialog', { name: 'Tilføj øvelser' });
  await picker.getByPlaceholder('Søg efter øvelse').fill('bænk');
  await picker.getByRole('button', { name: /^Bænkpres (Bryst|Ryg|Ben|Skuldre|Arme|Mave)/ }).click();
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
  await picker.getByRole('button', { name: /^Bænkpres (Bryst|Ryg|Ben|Skuldre|Arme|Mave)/ }).click();
  await picker.getByRole('button', { name: 'Tilføj (1)' }).click();
  const bench = workout.getByRole('article', { name: 'Bænkpres' });
  await bench.getByRole('button', { name: 'Variant for Bænkpres' }).click();
  const sheet = page.getByRole('dialog', { name: 'Variant: Bænkpres' });
  await sheet.getByLabel('Egen variant').fill('  Fødder oppe ');
  await sheet.getByRole('button', { name: 'Brug' }).click();
  await expect(bench.getByRole('button', { name: 'Variant for Bænkpres: Fødder oppe' })).toBeVisible();
});

test('en lettere "Pause"-bænk efter en tung almindelig bænk giver ikke "Under sidst", og en tungere "Pause"-bænk giver 🏆 (#481)', async ({ page }) => {
  const workout = page.getByRole('region', { name: 'Aktiv træning' });
  const bench = workout.getByRole('article', { name: 'Bænkpres', exact: true });
  async function push(weight: string, variation?: string) {
    await page.getByRole('button', { name: 'Start Push' }).click();
    if (variation) {
      await bench.getByRole('button', { name: 'Variant for Bænkpres' }).click();
      await page.getByRole('dialog', { name: 'Variant: Bænkpres' }).getByRole('button', { name: variation, exact: true }).click();
    }
    for (const n of [1, 2, 3]) {
      await bench.getByLabel(`Vægt sæt ${n}`).fill(weight);
      await bench.getByLabel(`Reps sæt ${n}`).fill('5');
      await bench.getByRole('button', { name: `Udført sæt ${n}` }).click();
    }
  }
  async function finish() {
    await workout.getByRole('button', { name: 'Afslut' }).click();
    await workout.getByRole('button', { name: 'Bekræft' }).click();
    await page.getByRole('button', { name: 'Luk', exact: true }).click();
  }

  await push('100');
  await finish();

  // Første gang med pause: 60 kg – ingen "Under sidst" og ingen rekord
  await push('60', 'Pause');
  await expect(bench.getByRole('img', { name: 'Under sidst' })).toHaveCount(0);
  await expect(bench.getByRole('img', { name: /^Ny rekord/ })).toHaveCount(0);
  await finish();

  // Anden gang med pause: 70 kg slår pause-rekorden, selvom almindelig bænk var 100 kg
  await push('70', 'Pause');
  await expect(bench.getByRole('img', { name: /^Ny rekord/ }).first()).toBeVisible();
  await expect(bench.getByRole('img', { name: 'Slog sidst' })).toBeVisible();
  await page.screenshot({ path: 'test-results/variation-record.png' });
});

test('øvelsessiden: "Pause"-chippen viser kun pause-sættene, og "Alle" viser begge (#482)', async ({ page }) => {
  const workout = page.getByRole('region', { name: 'Aktiv træning' });
  const bench = workout.getByRole('article', { name: 'Bænkpres', exact: true });
  async function push(weight: string, variation?: string) {
    await page.getByRole('button', { name: 'Start Push' }).click();
    if (variation) {
      await bench.getByRole('button', { name: 'Variant for Bænkpres' }).click();
      await page.getByRole('dialog', { name: 'Variant: Bænkpres' }).getByRole('button', { name: variation, exact: true }).click();
    }
    await bench.getByLabel('Vægt sæt 1').fill(weight);
    await bench.getByLabel('Reps sæt 1').fill('5');
    await bench.getByRole('button', { name: 'Udført sæt 1' }).click();
    await workout.getByRole('button', { name: 'Afslut' }).click();
    await workout.getByRole('button', { name: 'Bekræft' }).click();
    await page.getByRole('button', { name: 'Luk', exact: true }).click();
  }
  await push('100');
  await push('70', 'Pause');

  await page.getByRole('navigation').getByRole('button', { name: /Øvelser/ }).click();
  await page.getByRole('button', { name: /^Bænkpres/ }).first().click();
  const detail = page.getByRole('dialog', { name: 'Bænkpres' });
  const chips = detail.getByRole('group', { name: 'Vis variant' });
  await expect(chips.getByRole('button', { name: 'Alle' })).toHaveAttribute('aria-pressed', 'true');
  const historyList = detail.locator('h3:has-text("Historik") + ul');
  await expect(historyList.getByRole('listitem')).toHaveCount(2);
  await expect(historyList).toContainText('· Pause');

  await chips.getByRole('button', { name: 'Pause' }).click();
  await expect(chips.getByRole('button', { name: 'Pause' })).toHaveAttribute('aria-pressed', 'true');
  await expect(historyList.getByRole('listitem')).toHaveCount(1);
  await expect(historyList).toContainText('70 kg × 5');
  await expect(historyList).not.toContainText('100 kg');
  await expect(detail.getByRole('region', { name: 'Rekorder' })).not.toContainText('100 kg');
  await expect(detail.getByRole('region', { name: 'Rep-maks' })).not.toContainText('100 kg');
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'test-results/variation-filter.png' });

  await chips.getByRole('button', { name: 'Standard' }).click();
  await expect(historyList.getByRole('listitem')).toHaveCount(1);
  await expect(historyList).toContainText('100 kg');
});
