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

test('målvægt 80 kg med vejninger ned fra 84 kg viser "kg til målet" og en måned; tømt felt skjuler den (#460)', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const weights: [number, number][] = [];
  for (let d = 27; d >= 0; d -= 3) weights.push([d, Math.round((84 - (27 - d) * 0.07) * 10) / 10]);
  await seedWeighIns(page, weights);
  const section = page.getByRole('region', { name: 'Kropsmål' });
  const field = section.getByLabel('Målvægt (kg)');
  await field.fill('80');
  const status = section.getByLabel('Målvægt status');
  await expect(status).toContainText('kg til målet');
  await expect(status).toContainText(/ca\. (i starten af|midt i|i slutningen af) [a-z]+/);
  await expect(status).toContainText('i dette tempo');
  await expect(section.getByText(/over 1 % om ugen/)).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await section.locator('.target-weight').evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await page.screenshot({ path: 'test-results/target-weight.png' });

  // Huskes efter genindlæsning og kommer med i backup (gemt state)
  await page.reload();
  await page.getByRole('navigation').getByRole('button', { name: /Profil/ }).click();
  await expect(section.getByLabel('Målvægt (kg)')).toHaveValue('80');
  const saved = await page.evaluate(() => {
    const key = Object.keys(localStorage).find((k) => k.startsWith('loeft-state'))!;
    return JSON.parse(localStorage.getItem(key)!).targetWeight;
  });
  expect(saved).toBe(80);

  // Mål over nuværende vægt mens vægten falder → væk fra målet
  await section.getByLabel('Målvægt (kg)').fill('90');
  await expect(status).toContainText('Du bevæger dig væk fra målet');

  await section.getByLabel('Målvægt (kg)').fill('');
  await expect(section.getByLabel('Målvægt status')).toHaveCount(0);
});

test('et hurtigt fald i vægten viser et roligt tempo-hint (#460)', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const weights: [number, number][] = [];
  for (let d = 27; d >= 0; d -= 3) weights.push([d, Math.round((90 - (27 - d) * 0.2) * 10) / 10]);
  await seedWeighIns(page, weights);
  const section = page.getByRole('region', { name: 'Kropsmål' });
  await expect(section.getByText('Du taber dig hurtigt – over 1 % om ugen')).toBeVisible();
  await section.locator('.target-weight').evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await page.screenshot({ path: 'test-results/target-weight-fast.png' });
});
