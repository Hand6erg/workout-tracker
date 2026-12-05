import { expect, test, type Page } from '@playwright/test';

async function seed(page: Page, workouts: number) {
  await page.goto('./');
  const key = await page.evaluate(() => Object.keys(localStorage).find((k) => k.startsWith('loeft-state-') && !k.includes('unreadable'))!);
  await page.evaluate(
    ([k, n]) => {
      const s = JSON.parse(localStorage.getItem(k as string)!);
      const day = 86_400_000;
      s.history = Array.from({ length: n as number }, (_, i) => ({
        id: `w${i}`,
        name: 'Træning',
        startedAt: Date.now() - (i + 1) * day,
        finishedAt: Date.now() - (i + 1) * day + 3_600_000,
        exercises: [],
      }));
      localStorage.clear();
      localStorage.setItem(k as string, JSON.stringify(s));
    },
    [key, workouts],
  );
  await page.reload();
  return key;
}

const historyLength = (page: Page, key: string) =>
  page.evaluate((k) => JSON.parse(localStorage.getItem(k)!).history.length as number, key);

test('en afkortet backupfil afvises, og en gyldig skal bekræftes, før den erstatter data (#617)', async ({ page }) => {
  const key = await seed(page, 3);
  await page.getByRole('navigation').getByRole('button', { name: /Profil/ }).click();

  const dl = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Tag backup (JSON)' }).click();
  const fs = await import('node:fs/promises');
  const full = await fs.readFile((await (await dl).path())!, 'utf8');
  const file = page.locator('input[type="file"][accept="application/json"]');

  // Afkortet fil: afvises, intet ændres
  const truncated = full.slice(0, Math.floor(full.length / 2));
  expect(truncated).toContain('"version":1');
  await file.setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(truncated) });
  await expect(page.getByRole('status')).toHaveText('Filen kunne ikke læses. Dine data er ikke ændret.');
  await expect(page.getByRole('region', { name: 'Gendan backup?' })).toHaveCount(0);
  expect(await historyLength(page, key)).toBe(3);

  // Gyldig fil med 1 træning: spørger først, Annullér ændrer intet
  const one = JSON.parse(full);
  one.history = one.history.slice(0, 1);
  const oneFile = { name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(one)) };
  await file.setInputFiles(oneFile);
  const ask = page.getByRole('region', { name: 'Gendan backup?' });
  await expect(ask).toContainText('Filen indeholder 1 træning. Dine nuværende 3 træninger bliver erstattet.');
  await ask.scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/restore-confirm.png' });
  await ask.getByRole('button', { name: 'Annullér' }).click();
  await expect(ask).toHaveCount(0);
  expect(await historyLength(page, key)).toBe(3);

  // Samme fil igen, og nu "Gendan"
  await file.setInputFiles(oneFile);
  await ask.getByRole('button', { name: 'Gendan' }).click();
  await expect(page.getByRole('status')).toHaveText('Gendannet 1 træninger.');
  await expect.poll(() => historyLength(page, key)).toBe(1);
});
