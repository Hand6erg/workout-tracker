import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('./');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
});

const activeId = (page: import('@playwright/test').Page) =>
  page.evaluate(() => {
    const key = Object.keys(localStorage).find((k) => k.startsWith('loeft-state'));
    return key ? (JSON.parse(localStorage.getItem(key) ?? '{}').active?.id ?? null) : null;
  });

test('"Start tom træning" shortcut opens a running empty workout once (#533)', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('./?action=start-empty');
  const workout = page.getByRole('region', { name: 'Aktiv træning' });
  await expect(workout).toBeVisible();
  await expect(workout.getByRole('button', { name: '+ Tilføj øvelser' })).toBeVisible();
  await expect(page).not.toHaveURL(/action=/);
  await page.screenshot({ path: 'test-results/shortcut-empty.png' });

  await expect.poll(() => activeId(page)).not.toBeNull();
  const id = await activeId(page);
  await page.reload();
  await expect(page.getByRole('region', { name: 'Aktiv træning' })).toBeVisible();
  expect(await activeId(page)).toBe(id);
});

test('"Næste i programmet" starts the next template and keeps a running workout (#533)', async ({ page }) => {
  await page.getByRole('navigation').getByRole('button', { name: /Profil/ }).click();
  const program = page.getByRole('region', { name: 'Program' });
  await program.getByRole('button', { name: 'Tilføj Pull til program' }).click();
  await program.getByRole('button', { name: 'Tilføj Push til program' }).click();

  await page.goto('./?action=start-next');
  const workout = page.getByRole('region', { name: 'Aktiv træning' });
  await expect(workout).toBeVisible();
  await expect(workout.getByRole('article').first()).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => JSON.parse(localStorage.getItem(Object.keys(localStorage).find((k) => k.startsWith('loeft-state'))!)!).active?.name))
    .toBe('Pull');
  await expect(page).not.toHaveURL(/action=/);
  await expect.poll(() => activeId(page)).not.toBeNull();
  const id = await activeId(page);

  await page.goto('./?action=start-next');
  await expect(page.getByRole('region', { name: 'Aktiv træning' })).toBeVisible();
  await expect(page).not.toHaveURL(/action=/);
  expect(await activeId(page)).toBe(id);
});

test('"Log kropsvægt" shortcut opens Profile with the body weight field focused (#534)', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('./?action=log-weight');
  const weight = page.getByRole('region', { name: 'Kropsmål' }).getByLabel(/^Vægt/);
  await expect(weight).toBeFocused();
  await expect(weight).toBeInViewport();
  await expect(page).not.toHaveURL(/action=/);
  await expect(page.getByRole('region', { name: 'Aktiv træning' })).toHaveCount(0);
  await page.screenshot({ path: 'test-results/shortcut-log-weight.png' });

  await weight.fill('82,5');
  await page.getByRole('button', { name: 'Gem måling' }).click();
  await expect(page.getByRole('list', { name: 'Målinger' })).toContainText('82,5 kg');
});

test('shortcut tip in Profile only shows when Løft runs as an installed app (#534)', async ({ page }) => {
  const tip = 'Tip: Hold Løft-ikonet nede på hjemmeskærmen for at starte en træning direkte';
  await page.getByRole('navigation').getByRole('button', { name: /Profil/ }).click();
  await expect(page.getByRole('heading', { name: 'Profil' })).toBeVisible();
  await expect(page.getByText(tip)).toHaveCount(0);

  await page.addInitScript(() => {
    const orig = window.matchMedia.bind(window);
    window.matchMedia = (q: string) =>
      q.includes('display-mode: standalone') ? ({ ...orig(q), matches: true, media: q } as MediaQueryList) : orig(q);
  });
  await page.goto('./');
  await page.getByRole('navigation').getByRole('button', { name: /Profil/ }).click();
  await expect(page.getByText(tip)).toBeVisible();
});
