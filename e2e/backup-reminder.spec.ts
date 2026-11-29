import { expect, test } from '@playwright/test';

test('Profil viser "Ingen backup endnu" og datoen efter "Tag backup (JSON)" (#404)', async ({ page }) => {
  await page.goto('./');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.getByRole('navigation').getByRole('button', { name: /Profil/ }).click();
  await expect(page.getByText('Ingen backup endnu')).toBeVisible();

  const dl = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Tag backup (JSON)' }).click();
  expect((await dl).suggestedFilename()).toMatch(/^loeft-backup-.*\.json$/);

  const today = await page.evaluate(() => new Date().toLocaleDateString('da-DK', { day: 'numeric', month: 'short' }));
  await expect(page.getByText(`Sidste backup: ${today}`)).toBeVisible();
  await expect(page.getByText('Ingen backup endnu')).toHaveCount(0);

  await page.reload();
  await page.getByRole('navigation').getByRole('button', { name: /Profil/ }).click();
  await expect(page.getByText(`Sidste backup: ${today}`)).toBeVisible();
  await page.getByText(`Sidste backup: ${today}`).scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/backup-profile.png' });
});

async function logOldWorkouts(page: import('@playwright/test').Page) {
  await page.goto('./');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.getByRole('button', { name: 'Start tom træning' }).click();
  const workout = page.getByRole('region', { name: 'Aktiv træning' });
  await workout.getByRole('button', { name: '+ Tilføj øvelser' }).click();
  const picker = page.getByRole('dialog', { name: 'Tilføj øvelser' });
  await picker.getByPlaceholder('Søg efter øvelse').fill('bænk');
  await picker.getByRole('button', { name: /^Bænkpres/ }).first().click();
  await picker.getByRole('button', { name: 'Tilføj (1)' }).click();
  const card = workout.getByRole('article', { name: 'Bænkpres', exact: true });
  await card.getByLabel('Vægt sæt 1').fill('80');
  await card.getByLabel('Reps sæt 1').fill('8');
  await card.getByRole('button', { name: 'Udført sæt 1' }).click();
  await workout.getByRole('button', { name: 'Afslut' }).click();
  await workout.getByRole('button', { name: 'Bekræft' }).click();
  await page.getByRole('button', { name: 'Luk', exact: true }).click();
  // Lige efter den første træning er der ingen påmindelse endnu
  await expect(page.getByRole('region', { name: 'Backup-påmindelse' })).toHaveCount(0);
  // Gør den til tre gamle træninger (40, 30 og 20 dage siden) uden backup
  await page.evaluate(() => {
    const key = 'loeft-state-v1';
    const s = JSON.parse(localStorage.getItem(key)!);
    const w = s.history[0];
    const day = 24 * 3600 * 1000;
    s.history = [40, 30, 20].map((d, i) => ({
      ...w,
      id: `old${i}`,
      startedAt: Date.now() - d * day,
      finishedAt: Date.now() - d * day + 3600 * 1000,
    }));
    s.lastBackupAt = null;
    localStorage.setItem(key, JSON.stringify(s));
  });
  await page.reload();
}

test('backup-kortet på startskærmen: "Tag backup" henter filen og skjuler kortet (#405)', async ({ page }) => {
  await logOldWorkouts(page);
  const card = page.getByRole('region', { name: 'Backup-påmindelse' });
  await expect(card).toContainText('Dine 3 træninger findes kun på denne telefon');
  await card.scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/backup-card.png' });

  const dl = page.waitForEvent('download');
  await card.getByRole('button', { name: 'Tag backup' }).click();
  expect((await dl).suggestedFilename()).toMatch(/^loeft-backup-.*\.json$/);
  await expect(card).toHaveCount(0);

  await page.reload();
  await expect(page.getByRole('button', { name: 'Start tom træning' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Backup-påmindelse' })).toHaveCount(0);
});

test('"Ikke nu" skjuler backup-kortet, og en ny bruger ser intet kort (#405)', async ({ page }) => {
  await page.goto('./');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.getByRole('button', { name: 'Start tom træning' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Backup-påmindelse' })).toHaveCount(0);

  await logOldWorkouts(page);
  const card = page.getByRole('region', { name: 'Backup-påmindelse' });
  await expect(card).toBeVisible();
  await card.getByRole('button', { name: 'Ikke nu' }).click();
  await expect(card).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Start tom træning' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Backup-påmindelse' })).toHaveCount(0);
});
