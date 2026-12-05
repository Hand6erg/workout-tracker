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
  await expect(page.getByRole('region', { name: /^Mappe / })).toHaveCount(0);
  const cards = page.getByRole('article', { name: /^Skabelon / });
  await expect(cards).toHaveCount(3);
  await expect(cards.nth(0)).toHaveAccessibleName('Skabelon Fri');
  await expect(cards.nth(2)).toHaveAccessibleName('Skabelon Gammel');
});

test('"+ Ny mappe" fra en skabelon lægger den i mappen på startskærmen (#519)', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await seed(page, false);
  await page.getByRole('button', { name: 'Flyt Fri til mappe' }).click();
  const sheet = page.getByRole('dialog', { name: 'Flyt Fri til mappe' });
  await sheet.getByRole('button', { name: '+ Ny mappe' }).click();
  await sheet.getByLabel('Navn på ny mappe').fill('Upper/Lower');
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.screenshot({ path: 'test-results/template-folders-move.png' });
  await sheet.getByRole('button', { name: 'Opret og flyt' }).click();

  const folder = page.getByRole('region', { name: 'Mappe Upper/Lower' });
  await expect(folder.getByRole('button', { name: '📁 Upper/Lower · 1' })).toBeVisible();
  await expect(folder.getByRole('article', { name: 'Skabelon Fri' })).toBeVisible();

  // Flyt endnu en skabelon til den samme mappe
  await page.getByRole('button', { name: 'Flyt Hjem A til mappe' }).click();
  await page.getByRole('dialog', { name: 'Flyt Hjem A til mappe' }).getByRole('button', { name: '📁 Upper/Lower' }).click();
  await expect(folder.getByRole('article')).toHaveCount(2);

  // Omdøb mappen
  await folder.getByRole('button', { name: 'Omdøb mappen Upper/Lower' }).click();
  const rename = page.getByRole('dialog', { name: 'Omdøb Upper/Lower' });
  await rename.getByLabel('Mappenavn').fill('Program 1');
  await rename.getByRole('button', { name: 'Gem' }).click();
  await expect(page.getByRole('button', { name: '📁 Program 1 · 2' })).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.screenshot({ path: 'test-results/template-folders-actions.png' });
});

test('"Arkivér" og "Hent fra arkiv", og en slettet mappe beholder sine skabeloner (#519)', async ({ page }) => {
  await seed(page, true);
  await page.getByRole('button', { name: 'Arkivér Fri' }).click();
  await expect(page.getByRole('button', { name: '🗄 Arkiv · 2' })).toBeVisible();
  await expect(page.getByRole('article', { name: 'Skabelon Fri' })).toHaveCount(0);

  await page.getByRole('button', { name: '🗄 Arkiv · 2' }).click();
  await page.getByRole('button', { name: 'Hent Fri fra arkiv' }).click();
  await expect(page.getByRole('button', { name: '🗄 Arkiv · 1' })).toBeVisible();
  await expect(page.getByRole('article', { name: 'Skabelon Fri' })).toBeVisible();

  const home = page.getByRole('region', { name: 'Mappe Hjemme' });
  await home.getByRole('button', { name: 'Slet mappe' }).click();
  await home.getByRole('button', { name: 'Slet mappen? Skabelonerne beholdes' }).click();
  await expect(page.getByRole('region', { name: 'Mappe Hjemme' })).toHaveCount(0);
  await expect(page.getByRole('article', { name: 'Skabelon Hjem A' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('article', { name: 'Skabelon Hjem A' })).toBeVisible();
});

test('"Sortér" flytter skabeloner op og ned, og rækkefølgen huskes (#520)', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.evaluate(() => {
    const key = 'loeft-state-v1';
    const s = JSON.parse(localStorage.getItem(key)!);
    const ex = [{ exerciseId: 'squat', sets: 3, reps: 5 }];
    s.templates = [
      { id: 'a', name: 'A', exercises: ex },
      { id: 'b', name: 'B', exercises: ex },
      { id: 'c', name: 'C', exercises: ex },
    ];
    localStorage.setItem(key, JSON.stringify(s));
  });
  await page.reload();

  await page.getByRole('button', { name: 'Sortér skabeloner' }).click();
  await expect(page.getByRole('button', { name: 'Flyt A op' })).toBeDisabled();
  await page.getByRole('button', { name: 'Flyt C op' }).click();
  await page.getByRole('button', { name: 'Flyt C op' }).click();
  await expect(page.getByRole('button', { name: 'Flyt C op' })).toBeDisabled();
  await page.getByRole('heading', { name: 'Skabeloner' }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/template-sort.png' });
  await page.getByRole('button', { name: 'Færdig med at sortere' }).click();

  const names = async () =>
    page.getByRole('article', { name: /^Skabelon / }).evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')));
  await expect.poll(names).toEqual(['Skabelon C', 'Skabelon A', 'Skabelon B']);
  await page.reload();
  await expect.poll(names).toEqual(['Skabelon C', 'Skabelon A', 'Skabelon B']);
  await expect(page.getByRole('button', { name: 'Start C' })).toBeVisible();
});

test('"Sortér" flytter mapper, men "Arkiv" bliver sidst (#520)', async ({ page }) => {
  await page.evaluate(() => {
    const key = 'loeft-state-v1';
    const s = JSON.parse(localStorage.getItem(key)!);
    const ex = [{ exerciseId: 'squat', sets: 3, reps: 5 }];
    s.templates = [
      { id: 'a', name: 'A', exercises: ex, folder: 'Hjemme' },
      { id: 'b', name: 'B', exercises: ex, folder: 'Ferie' },
      { id: 'c', name: 'C', exercises: ex, archived: true },
    ];
    s.templateFolders = ['Hjemme', 'Ferie'];
    localStorage.setItem(key, JSON.stringify(s));
  });
  await page.reload();

  await page.getByRole('button', { name: 'Sortér skabeloner' }).click();
  await expect(page.getByRole('button', { name: 'Flyt mappen Arkiv op' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Flyt mappen Arkiv ned' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Flyt mappen Ferie ned' })).toBeDisabled();
  await page.getByRole('button', { name: 'Flyt mappen Hjemme ned' }).click();
  await page.getByRole('button', { name: 'Færdig med at sortere' }).click();

  const folders = async () =>
    page.getByRole('region', { name: /^Mappe / }).evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')));
  await expect.poll(folders).toEqual(['Mappe Ferie', 'Mappe Hjemme', 'Mappe Arkiv']);
  await page.reload();
  await expect.poll(folders).toEqual(['Mappe Ferie', 'Mappe Hjemme', 'Mappe Arkiv']);
});
