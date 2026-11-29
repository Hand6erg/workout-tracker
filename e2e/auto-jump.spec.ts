import { expect, test, type Page } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 780 });
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
});

async function tickBench(page: Page) {
  const bench = page.getByRole('article', { name: 'Bænkpres', exact: true });
  for (const n of [1, 2, 3]) {
    await bench.getByLabel(`Vægt sæt ${n}`).fill('60');
    await bench.getByLabel(`Reps sæt ${n}`).fill('8');
    await bench.getByRole('button', { name: `Udført sæt ${n}` }).click();
  }
}

test('efter sidste sæt i Bænkpres fremhæves og vises første sæt i næste øvelse (#390)', async ({ page }) => {
  await page.getByRole('button', { name: 'Start Push' }).click();
  const bench = page.getByRole('article', { name: 'Bænkpres', exact: true });
  await bench.getByLabel('Vægt sæt 1').fill('60');
  await bench.getByLabel('Reps sæt 1').fill('8');
  await bench.getByRole('button', { name: 'Udført sæt 1' }).click();
  // Næste sæt i samme øvelse
  await expect(bench.locator('tr[aria-current="step"]')).toHaveCount(1);
  await expect(bench.locator('tr[aria-current="step"]').getByLabel('Vægt sæt 2')).toBeVisible();
  await bench.getByRole('button', { name: 'Udført sæt 1' }).click(); // fjern krydset igen
  await expect(page.locator('tr[aria-current="step"]')).toHaveCount(0);

  await tickBench(page);
  await expect(bench.locator('tr[aria-current="step"]')).toHaveCount(0);
  const next = page.getByRole('article', { name: 'Militærpres', exact: true }).locator('tr[aria-current="step"]');
  await expect(next).toHaveCount(1);
  await expect(next.getByLabel('Vægt sæt 1')).toBeVisible();
  await expect(next).toBeInViewport();
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'test-results/auto-jump.png' });

  // Et tryk på et andet sæt fjerner fremhævningen
  await bench.getByLabel('Vægt sæt 1').click();
  await expect(page.locator('tr[aria-current="step"]')).toHaveCount(0);
});

test('med "Hop til næste sæt" slået fra fremhæves intet sæt (#390)', async ({ page }) => {
  await page.getByRole('navigation').getByRole('button', { name: /Profil/ }).click();
  const toggle = page.getByLabel(/Hop til næste sæt/);
  await expect(toggle).toBeChecked();
  await toggle.uncheck();
  await page.reload();
  await page.getByRole('navigation').getByRole('button', { name: /Profil/ }).click();
  await expect(page.getByLabel(/Hop til næste sæt/)).not.toBeChecked();

  await page.getByRole('navigation').getByRole('button', { name: /Træning/ }).click();
  await page.getByRole('button', { name: 'Start Push' }).click();
  await tickBench(page);
  await expect(page.locator('tr[aria-current="step"]')).toHaveCount(0);
});
