import { expect, test } from '@playwright/test';

test('ulæselige gemte data overskrives ikke, men gemmes som kopi, der kan hentes (#616)', async ({ page }) => {
  await page.goto('./');
  const storageKey = await page.evaluate(() => Object.keys(localStorage).find((k) => k.startsWith('loeft-state-') && !k.includes('unreadable'))!);
  const corrupt = '{"version":1,"history":[{"id":"w1","name":"Ben"';
  await page.evaluate(([k, v]) => {
    localStorage.clear();
    localStorage.setItem(k, v);
  }, [storageKey, corrupt]);
  await page.reload();

  const card = page.getByRole('region', { name: 'Ulæselige data' });
  await expect(card.getByText('Dine gemte data kunne ikke læses.')).toBeVisible();
  await expect(card.getByText(/Vi har gemt en kopi/)).toBeVisible();
  await card.scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/unreadable-card.png' });

  // Den rå tekst ligger stadig i en kopi, også efter appen har gemt sin nye tomme tilstand
  const copies = () =>
    page.evaluate((k) => Object.keys(localStorage).filter((x) => x.startsWith(`${k}-unreadable-`)).map((x) => localStorage.getItem(x)), storageKey);
  await expect.poll(copies).toEqual([corrupt]);

  const dl = page.waitForEvent('download');
  await card.getByRole('button', { name: 'Hent kopien' }).click();
  const file = await dl;
  expect(file.suggestedFilename()).toMatch(/^loeft-gemte-data-.*\.json$/);
  const fs = await import('node:fs/promises');
  expect(await fs.readFile((await file.path())!, 'utf8')).toBe(corrupt);

  // Genindlæsning laver ikke en ekstra kopi, og kortet vises stadig
  await page.reload();
  await expect(page.getByRole('region', { name: 'Ulæselige data' })).toBeVisible();
  await expect.poll(copies).toEqual([corrupt]);

  // "Slet kopien" kræver bekræftelse
  const del = page.getByRole('region', { name: 'Ulæselige data' }).getByRole('button', { name: 'Slet kopien' });
  await del.click();
  await page.getByRole('button', { name: 'Tryk igen for at slette' }).click();
  await expect(page.getByRole('region', { name: 'Ulæselige data' })).toHaveCount(0);
  await expect.poll(copies).toEqual([]);
  await page.reload();
  await expect(page.getByRole('region', { name: 'Ulæselige data' })).toHaveCount(0);
});

test('data fra en nyere version af appen bevares som kopi (#616)', async ({ page }) => {
  await page.goto('./');
  const storageKey = await page.evaluate(() => Object.keys(localStorage).find((k) => k.startsWith('loeft-state-') && !k.includes('unreadable'))!);
  const future = JSON.stringify({ version: 2, history: [{ id: 'w1' }] });
  await page.evaluate(([k, v]) => {
    localStorage.clear();
    localStorage.setItem(k, v);
  }, [storageKey, future]);
  await page.reload();
  await expect(page.getByText('Dine data er gemt af en nyere version af Løft og kan ikke læses af denne.')).toBeVisible();
  const copy = await page.evaluate((k) => {
    const c = Object.keys(localStorage).find((x) => x.startsWith(`${k}-unreadable-`));
    return c ? localStorage.getItem(c) : null;
  }, storageKey);
  expect(copy).toBe(future);
});
