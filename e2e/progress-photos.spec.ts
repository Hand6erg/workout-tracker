import { expect, test, type Page } from '@playwright/test';

/** Et lille testbillede (PNG) tegnet i browseren */
async function testImage(page: Page, color: string): Promise<Buffer> {
  const dataUrl = await page.evaluate((c) => {
    const canvas = document.createElement('canvas');
    canvas.width = 300;
    canvas.height = 400;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = c;
    ctx.fillRect(0, 0, 300, 400);
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(150, 110, 50, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(95, 170, 110, 200);
    return canvas.toDataURL('image/png');
  }, color);
  return Buffer.from(dataUrl.split(',')[1], 'base64');
}

async function addPhoto(page: Page, opts: { color: string; pose?: string; date?: string }) {
  const section = page.getByRole('region', { name: 'Fremskridtsfotos' });
  await section.getByLabel('Vælg foto').setInputFiles({ name: 'foto.png', mimeType: 'image/png', buffer: await testImage(page, opts.color) });
  // Nedskaleringen kan tage lidt tid på en travl CI-maskine
  await expect(section.getByRole('img', { name: 'Valgt foto' })).toBeVisible({ timeout: 15_000 });
  if (opts.pose) await section.getByRole('group', { name: 'Stilling' }).getByRole('button', { name: opts.pose }).click();
  if (opts.date) await section.getByLabel('Dato').fill(opts.date);
  await section.getByRole('button', { name: 'Gem foto' }).click();
  await expect(section.getByRole('button', { name: 'Gem foto' })).toHaveCount(0);
}

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-03T12:00:00') });
  await page.goto('./');
  await page.evaluate(async () => {
    localStorage.clear();
    await new Promise((r) => {
      const req = indexedDB.deleteDatabase('loeft-photos');
      req.onsuccess = req.onerror = req.onblocked = r;
    });
  });
  await page.reload();
  await page.getByRole('navigation').getByRole('button', { name: /Profil/ }).click();
});

test('tilføj et foto "Forfra", se det i galleriet efter genindlæsning og slet det (#496)', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.emulateMedia({ colorScheme: 'light' });
  const section = page.getByRole('region', { name: 'Fremskridtsfotos' });
  await expect(section.getByText('Fotos bliver kun på denne telefon')).toBeVisible();
  await expect(section.getByText('Ingen fotos endnu.')).toBeVisible();

  await addPhoto(page, { color: '#3a7bd5', pose: 'Forfra' });
  const gallery = section.getByLabel('Fotogalleri');
  await expect(gallery.getByRole('heading', { name: '3. dec. 2026' })).toBeVisible();
  await expect(gallery.getByRole('button', { name: 'Forfra, 3. dec. 2026' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await section.scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/progress-photos.png' });

  // Stadig der efter genindlæsning
  await page.reload();
  await page.getByRole('navigation').getByRole('button', { name: /Profil/ }).click();
  const thumb = section.getByLabel('Fotogalleri').getByRole('button', { name: 'Forfra, 3. dec. 2026' });
  await expect(thumb).toBeVisible();

  // Åbn stort og slet med bekræftelse
  await thumb.click();
  const dialog = page.getByRole('dialog', { name: 'Forfra · 3. dec. 2026' });
  await expect(dialog.getByRole('img', { name: 'Forfra, 3. dec. 2026' })).toBeVisible();
  await page.screenshot({ path: 'test-results/progress-photo-large.png', animations: 'disabled' });
  await dialog.getByRole('button', { name: 'Slet foto' }).click();
  await dialog.getByRole('button', { name: 'Tryk igen for at slette' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(section.getByText('Ingen fotos endnu.')).toBeVisible();
});

test('foto med en anden dato og stilling vises under den dag med kropsvægten (#496)', async ({ page }) => {
  await page.evaluate(() => {
    const key = Object.keys(localStorage).find((k) => k.startsWith('loeft-state'))!;
    const s = JSON.parse(localStorage.getItem(key)!);
    s.bodyLog = [{ id: 'm1', date: new Date('2026-11-02T08:00:00').getTime(), weight: 84.4 }];
    localStorage.setItem(key, JSON.stringify(s));
  });
  await page.reload();
  await page.getByRole('navigation').getByRole('button', { name: /Profil/ }).click();
  await addPhoto(page, { color: '#d53a7b', pose: 'Fra siden', date: '2026-11-01' });
  const section = page.getByRole('region', { name: 'Fremskridtsfotos' });
  await section.getByRole('button', { name: 'Fra siden, 1. nov. 2026' }).click();
  await expect(page.getByRole('dialog').getByText('84,4 kg')).toBeVisible();
});

test('"Sammenlign" viser to "Forfra"-fotos side om side med tiden imellem (#497)', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.emulateMedia({ colorScheme: 'light' });
  await page.evaluate(() => {
    const key = Object.keys(localStorage).find((k) => k.startsWith('loeft-state'))!;
    const s = JSON.parse(localStorage.getItem(key)!);
    s.bodyLog = [
      { id: 'm1', date: new Date('2026-09-10T08:00:00').getTime(), weight: 85 },
      { id: 'm2', date: new Date('2026-12-02T08:00:00').getTime(), weight: 81.8 },
    ];
    localStorage.setItem(key, JSON.stringify(s));
  });
  await page.reload();
  await page.getByRole('navigation').getByRole('button', { name: /Profil/ }).click();
  const section = page.getByRole('region', { name: 'Fremskridtsfotos' });

  // Kun én dag: ingen "Sammenlign"
  await addPhoto(page, { color: '#3a7bd5', pose: 'Forfra', date: '2026-09-10' });
  await addPhoto(page, { color: '#7b3ad5', pose: 'Fra siden', date: '2026-09-10' });
  await expect(section.getByRole('button', { name: /Sammenlign/ })).toHaveCount(0);

  await addPhoto(page, { color: '#2a9d6a', pose: 'Forfra', date: '2026-12-03' });
  await section.getByRole('button', { name: /Sammenlign/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Sammenlign fotos' });
  await expect(dialog.getByRole('img', { name: 'Før: Forfra, 10. sep. 2026' })).toBeVisible();
  await expect(dialog.getByRole('img', { name: 'Efter: Forfra, 3. dec. 2026' })).toBeVisible();
  await expect(dialog.getByLabel('Forskel')).toHaveText('−3,2 kg på 12 uger');
  await expect(dialog.getByText('85 kg')).toBeVisible();
  // "Fra siden" har kun én dag
  await expect(dialog.getByRole('button', { name: 'Fra siden' })).toBeDisabled();

  // Begge fotos er side om side inden for 360 px
  // Mål begge på samme tid, når arkets glide-animation er færdig
  await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished)));
  const [before, after] = await page.evaluate(() =>
    ['Før', 'Efter'].map((p) => {
      const r = document.querySelector(`img[alt^="${p}:"]`)!.getBoundingClientRect();
      return { x: r.x, y: r.y, width: r.width };
    }),
  );
  expect(Math.abs(before.y - after.y)).toBeLessThan(1);
  expect(after.x).toBeGreaterThanOrEqual(before.x + before.width);
  expect(after.x + after.width).toBeLessThanOrEqual(360);
  await page.screenshot({ path: 'test-results/progress-photos-compare.png', animations: 'disabled' });

  // Vælg en anden dag: samme dag på begge sider
  await dialog.getByLabel('Dato før').selectOption({ label: '3. dec. 2026' });
  await expect(dialog.getByLabel('Forskel')).toHaveText('±0 kg på samme dag');
});

test('"Eksportér fotos" henter fotoet med dato og stilling i filnavnet (#498)', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.emulateMedia({ colorScheme: 'light' });
  // Ingen delemenu i testbrowseren: så hentes filerne
  await page.evaluate(() => Object.defineProperty(navigator, 'canShare', { value: undefined, configurable: true }));
  const section = page.getByRole('region', { name: 'Fremskridtsfotos' });
  await expect(section.getByRole('button', { name: 'Eksportér fotos' })).toHaveCount(0);
  await addPhoto(page, { color: '#3a7bd5', pose: 'Forfra', date: '2026-11-27' });

  const downloadPromise = page.waitForEvent('download');
  await section.getByRole('button', { name: 'Eksportér fotos' }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe('loeft-2026-11-27-forfra.jpg');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await section.scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/progress-photos-export.png' });
});

test('backup-noten står i Profil, backuppen har ingen fotos, og "Slet alle data" sletter fotoene (#498)', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.emulateMedia({ colorScheme: 'light' });
  await addPhoto(page, { color: '#3a7bd5', pose: 'Forfra' });
  const note = page.getByText('Fremskridtsfotos er ikke med i backup – brug Eksportér fotos');
  await expect(note).toBeVisible();
  await note.scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/progress-photos-backup-note.png' });

  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Tag backup (JSON)' }).click();
  const download = await downloadPromise;
  const fs = await import('node:fs/promises');
  const json = await fs.readFile((await download.path())!, 'utf8');
  expect(json).not.toMatch(/photo|data:image/i);

  await page.getByRole('button', { name: 'Slet alle data' }).click();
  await page.getByRole('button', { name: 'Tryk igen for at bekræfte' }).click();
  const section = page.getByRole('region', { name: 'Fremskridtsfotos' });
  await expect(section.getByText('Ingen fotos endnu.')).toBeVisible();
  await page.reload();
  await page.getByRole('navigation').getByRole('button', { name: /Profil/ }).click();
  await expect(section.getByText('Ingen fotos endnu.')).toBeVisible();
});
