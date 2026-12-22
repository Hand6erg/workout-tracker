import { expect, test } from '@playwright/test';
import { seedState } from './seed';

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 780 });
  await seedState(page, null);
  await page.goto('/');
});

const bar = (page: import('@playwright/test').Page) => page.getByRole('button', { name: /^Fremskridt:/ });

async function plannedCount(page: import('@playwright/test').Page) {
  const text = (await bar(page).textContent()) ?? '';
  const m = text.match(/^0 af (\d+) sæt/);
  expect(m, text).not.toBeNull();
  return Number(m![1]);
}

test('fremskridtsbjælken tæller afkrydsede sæt, nye sæt og opvarmning live (#576)', async ({ page }) => {
  await page.getByRole('button', { name: 'Start Push' }).click();
  const n = await plannedCount(page);
  await expect(bar(page)).toHaveText(`0 af ${n} sæt`);

  const bench = page.getByRole('article', { name: 'Bænkpres', exact: true });
  await bench.getByLabel('Vægt sæt 1').fill('60');
  await bench.getByLabel('Reps sæt 1').fill('8');
  await bench.getByRole('button', { name: 'Udført sæt 1' }).click();
  await expect(bar(page)).toHaveText(`1 af ${n} sæt`);
  await expect(bar(page)).toHaveAccessibleName(`Fremskridt: 1 af ${n} sæt – gå til næste sæt`);

  await bench.getByRole('button', { name: '+ Tilføj sæt' }).click();
  await expect(bar(page)).toHaveText(`1 af ${n + 1} sæt`);

  // Et opvarmningssæt tæller ikke med
  await bench.getByRole('button', { name: 'Valg for sæt 2' }).click();
  await page.getByRole('button', { name: /Opvarmning/ }).click();
  await expect(bar(page)).toHaveText(`1 af ${n} sæt`);
});

test('et tryk på fremskridtsbjælken fremhæver det første ufærdige sæt (#576)', async ({ page }) => {
  await page.getByRole('button', { name: 'Start Push' }).click();
  const bench = page.getByRole('article', { name: 'Bænkpres', exact: true });
  await bench.getByLabel('Vægt sæt 1').fill('60');
  await bench.getByLabel('Reps sæt 1').fill('8');
  await bench.getByRole('button', { name: 'Udført sæt 1' }).click();
  // Fremhævningen fra krydset fjernes ved et tryk på et andet sæt
  await bench.getByLabel('Vægt sæt 3').click();
  await expect(page.locator('tr[aria-current="step"]')).toHaveCount(0);

  await bar(page).click();
  const next = page.locator('tr[aria-current="step"]');
  await expect(next).toHaveCount(1);
  await expect(next.getByLabel('Vægt sæt 2')).toBeVisible();
  await expect(next).toBeInViewport();
});

test('når alle sæt er klaret, bliver bjælken grøn (#576)', async ({ page }) => {
  await page.getByRole('button', { name: 'Start tom træning' }).click();
  await expect(bar(page)).toHaveCount(0);
  await page.getByRole('button', { name: '+ Tilføj øvelser' }).click();
  const picker = page.getByRole('dialog', { name: 'Tilføj øvelser' });
  await picker.getByPlaceholder('Søg efter øvelse').fill('bænk');
  await picker.getByRole('button', { name: /^Bænkpres (Bryst|Ryg|Ben|Skuldre|Arme|Mave)/ }).click();
  await picker.getByRole('button', { name: 'Tilføj (1)' }).click();
  const bench = page.getByRole('article', { name: 'Bænkpres', exact: true });
  await bench.getByLabel('Vægt sæt 1').fill('60');
  await bench.getByLabel('Reps sæt 1').fill('8');
  await bench.getByRole('button', { name: 'Udført sæt 1' }).click();
  await expect(bar(page)).toHaveText('Alle 1 sæt klaret ✓');
  await expect(bar(page)).toHaveClass(/complete/);
});
