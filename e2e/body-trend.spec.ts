import { expect, test } from '@playwright/test';

async function seedWeighIns(page: import('@playwright/test').Page, weights: [number, number][]) {
  await page.evaluate((list) => {
    const key = Object.keys(localStorage).find((k) => k.startsWith('loeft-state'))!;
    const s = JSON.parse(localStorage.getItem(key)!);
    const now = Date.now();
    s.bodyLog = list.map(([daysAgo, weight], i) => ({ id: `m${i}`, date: now - daysAgo * 24 * 3600 * 1000, weight }));
    localStorage.setItem(key, JSON.stringify(s));
  }, weights);
  await page.reload();
  await page.getByRole('navigation').getByRole('button', { name: /Profil/ }).click();
}

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date('2026-03-01T12:00:00') });
  await page.goto('./');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
});

test('kropsmål viser 7-dages gennemsnit som linje og "kg/uge" efter 4 ugers vejninger (#459)', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.emulateMedia({ colorScheme: 'light' });
  // Vejning hver anden dag i 4 uger, ca. −0,5 kg/uge med lidt støj
  const weights: [number, number][] = [];
  for (let d = 27; d >= 0; d -= 2) weights.push([d, Math.round((84 - ((27 - d) / 7) * 0.5 + (d % 4 ? 0.3 : -0.3)) * 10) / 10]);
  await seedWeighIns(page, weights);

  const section = page.getByRole('region', { name: 'Kropsmål' });
  await expect(section.getByTestId('trend-line')).toHaveCount(1);
  await expect(section.getByText('Gult = gennemsnit af 7 dage')).toBeVisible();
  await expect(section.getByText(/Trend: −0,\d kg\/uge \(sidste 4 uger\)/)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await section.locator('.body-chart').scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/body-trend.png' });

  // Fedt-procent har ingen trendlinje
  await section.getByRole('button', { name: 'Fedt' }).click();
  await expect(section.getByTestId('trend-line')).toHaveCount(0);
});

test('med kun 2 vejninger vises ingen trend-tekst (#459)', async ({ page }) => {
  await seedWeighIns(page, [
    [3, 84],
    [0, 83.5],
  ]);
  const section = page.getByRole('region', { name: 'Kropsmål' });
  await expect(section.getByRole('img', { name: /Vægt over tid/ })).toBeVisible();
  await expect(section.getByText(/kg\/uge/)).toHaveCount(0);
});

test('i mørkt tema er trendlinjen også synlig (#459)', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.emulateMedia({ colorScheme: 'dark' });
  const weights: [number, number][] = [];
  for (let d = 27; d >= 0; d -= 3) weights.push([d, 84 - (27 - d) * 0.07]);
  await seedWeighIns(page, weights);
  const line = page.getByTestId('trend-line');
  await expect(line).toHaveCount(1);
  const stroke = await line.evaluate((el) => getComputedStyle(el).stroke);
  expect(stroke).not.toBe('none');
  await page.locator('.body-chart').scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/body-trend-dark.png' });
});
