import { expect, test, type Page } from '@playwright/test';
import { seedState } from './seed';

test.beforeEach(async ({ page }) => {
  await seedState(page, null);
  await page.goto('/');
});

async function startWithBench(page: Page) {
  await page.getByRole('button', { name: 'Start tom træning' }).click();
  const workout = page.getByRole('region', { name: 'Aktiv træning' });
  await workout.getByRole('button', { name: '+ Tilføj øvelser' }).click();
  const picker = page.getByRole('dialog', { name: 'Tilføj øvelser' });
  await picker.getByPlaceholder('Søg efter øvelse').fill('bænk');
  await picker.getByRole('button', { name: /^Bænkpres (Bryst|Ryg|Ben|Skuldre|Arme|Mave)/ }).click();
  await picker.getByRole('button', { name: 'Tilføj (1)' }).click();
  const bench = workout.getByRole('article', { name: 'Bænkpres' });
  await bench.getByRole('button', { name: '+ Tilføj sæt' }).click();
  return bench;
}

test('quick note "Fik hjælp" on set 2 shows 💬 on set 2 only and survives a reload (#645)', async ({ page }) => {
  const bench = await startWithBench(page);
  await bench.getByRole('button', { name: 'Valg for sæt 2' }).click();
  await page.getByRole('dialog', { name: 'Sæt 2' }).getByRole('button', { name: '💬 Note' }).click();

  const sheet = page.getByRole('dialog', { name: 'Note til sæt 2' });
  await sheet.getByRole('button', { name: 'Fik hjælp' }).click();
  await expect(sheet.getByRole('button', { name: 'Fik hjælp' })).toHaveAttribute('aria-pressed', 'true');
  await expect(sheet.getByLabel('Note til sæt 2')).toHaveValue('Fik hjælp');
  await sheet.getByRole('button', { name: 'Færdig' }).click();

  await expect(bench.getByRole('button', { name: 'Note på sæt 2: Fik hjælp' })).toBeVisible();
  await expect(bench.getByRole('button', { name: /^Note på sæt 1/ })).toHaveCount(0);

  await page.reload();
  const again = page.getByRole('region', { name: 'Aktiv træning' }).getByRole('article', { name: 'Bænkpres' });
  await expect(again.getByRole('button', { name: 'Note på sæt 2: Fik hjælp' })).toBeVisible();
  await expect(again.getByRole('button', { name: /^Note på sæt 1/ })).toHaveCount(0);
});

test('own note, then "Fjern note" removes the 💬 (#645)', async ({ page }) => {
  const bench = await startWithBench(page);
  await bench.getByRole('button', { name: 'Valg for sæt 1' }).click();
  await page.getByRole('dialog', { name: 'Sæt 1' }).getByRole('button', { name: '💬 Note' }).click();
  const sheet = page.getByRole('dialog', { name: 'Note til sæt 1' });
  await sheet.getByLabel('Note til sæt 1').fill('Spotter på sidste rep');
  await sheet.getByRole('button', { name: 'Færdig' }).click();

  const badge = bench.getByRole('button', { name: 'Note på sæt 1: Spotter på sidste rep' });
  await expect(badge).toBeVisible();

  // Tapping the 💬 opens the note again
  await badge.click();
  await expect(sheet.getByLabel('Note til sæt 1')).toHaveValue('Spotter på sidste rep');
  await sheet.getByRole('button', { name: 'Fjern note' }).click();
  await expect(sheet).toBeHidden();
  await expect(bench.getByRole('button', { name: /^Note på sæt/ })).toHaveCount(0);

  // The set menu now offers "Note" again rather than "Ret note"
  await bench.getByRole('button', { name: 'Valg for sæt 1' }).click();
  await expect(page.getByRole('dialog', { name: 'Sæt 1' }).getByRole('button', { name: '💬 Note' })).toBeVisible();
});

test('a set note shows in History, on the exercise page and as 💬 in "Forrige" next time (#646)', async ({ page }) => {
  const bench = await startWithBench(page);
  for (const n of [1, 2]) {
    await bench.getByLabel(`Vægt sæt ${n}`).fill('60');
    await bench.getByLabel(`Reps sæt ${n}`).fill('8');
    await bench.getByRole('button', { name: `Udført sæt ${n}` }).click();
  }
  await bench.getByRole('button', { name: 'Valg for sæt 2' }).click();
  await page.getByRole('dialog', { name: 'Sæt 2' }).getByRole('button', { name: '💬 Note' }).click();
  await page.getByRole('dialog', { name: 'Note til sæt 2' }).getByRole('button', { name: 'Fik hjælp' }).click();
  await page.getByRole('dialog', { name: 'Note til sæt 2' }).getByRole('button', { name: 'Færdig' }).click();

  const workout = page.getByRole('region', { name: 'Aktiv træning' });
  await workout.getByRole('button', { name: 'Afslut' }).click();
  await workout.getByRole('button', { name: 'Bekræft' }).click();
  await page.getByRole('button', { name: 'Luk', exact: true }).click();

  await page.getByRole('button', { name: 'Historik' }).click();
  await page.getByRole('button', { name: /^Træning / }).first().click();
  const detail = page.getByRole('dialog');
  await expect(detail.getByRole('listitem').nth(1)).toContainText('💬 Fik hjælp');
  await expect(detail.getByRole('listitem').nth(0)).not.toContainText('💬');
  await expect(detail.getByText('💬 Fik hjælp')).toHaveCount(1);
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'test-results/set-notes-history.png' });
  await detail.getByRole('button', { name: 'Luk', exact: true }).click();

  await page.getByRole('navigation').getByRole('button', { name: /Øvelser/ }).click();
  await page.getByRole('button', { name: /^Bænkpres/ }).first().click();
  const exercise = page.getByRole('dialog', { name: 'Bænkpres' });
  await expect(exercise).toContainText('60 kg × 8 · 60 kg × 8 (💬 Fik hjælp)');
  await exercise.getByRole('button', { name: 'Luk', exact: true }).click();

  await page.getByRole('navigation').getByRole('button', { name: /Træning/ }).click();
  const next = await startWithBench(page);
  await expect(next.getByRole('img', { name: 'Note sidst sæt 2: Fik hjælp' })).toBeVisible();
  await expect(next.getByRole('img', { name: /^Note sidst sæt 1/ })).toHaveCount(0);
});
