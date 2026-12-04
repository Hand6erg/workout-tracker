import { expect, test, type Page } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
});

/** Tre skabeloner: "Fri" uden mappe, "Hjem A" i "Hjemme" og "Gammel" i "Arkiv" */
async function seed(page: Page, folders: boolean) {
  await page.evaluate((folders) => {
    const key = 'loeft-state-v1';
    const s = JSON.parse(localStorage.getItem(key)!);
    const ex = [{ exerciseId: 'squat', sets: 3, reps: 5 }];
    s.templates = [
      { id: 't1', name: 'Fri', exercises: ex },
      { id: 't2', name: 'Hjem A', exercises: ex, ...(folders ? { folder: 'Hjemme' } : {}) },
      { id: 't3', name: 'Gammel', exercises: ex, ...(folders ? { archived: true } : {}) },
    ];
    if (folders) s.templateFolders = ['Hjemme'];
    localStorage.setItem(key, JSON.stringify(s));
  }, folders);
  await page.reload();
}

test('mapper på startskærmen kan foldes sammen, "Arkiv" er lukket og det huskes (#518)', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await seed(page, true);

  const home = page.getByRole('button', { name: '📁 Hjemme · 1' });
  const archive = page.getByRole('button', { name: '🗄 Arkiv · 1' });
  await expect(home).toHaveAttribute('aria-expanded', 'true');
  await expect(archive).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByRole('article', { name: 'Skabelon Fri' })).toBeVisible();
  await expect(page.getByRole('article', { name: 'Skabelon Hjem A' })).toBeVisible();
  await expect(page.getByRole('article', { name: 'Skabelon Gammel' })).toHaveCount(0);
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.screenshot({ path: 'test-results/template-folders.png' });

  await home.click();
  await expect(page.getByRole('article', { name: 'Skabelon Hjem A' })).toHaveCount(0);
  await archive.click();
  await expect(page.getByRole('article', { name: 'Skabelon Gammel' })).toBeVisible();

  await page.reload();
  await expect(page.getByRole('button', { name: '📁 Hjemme · 1' })).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByRole('article', { name: 'Skabelon Hjem A' })).toHaveCount(0);
  await expect(page.getByRole('article', { name: 'Skabelon Gammel' })).toBeVisible();
});

test('uden mapper ser skabelonlisten ud som før (#518)', async ({ page }) => {
  await seed(page, false);
  await expect(page.getByRole('button', { name: /Arkiv|📁/ })).toHaveCount(0);
  const cards = page.getByRole('article', { name: /^Skabelon / });
  await expect(cards).toHaveCount(3);
  await expect(cards.nth(0)).toHaveAccessibleName('Skabelon Fri');
  await expect(cards.nth(2)).toHaveAccessibleName('Skabelon Gammel');
});
