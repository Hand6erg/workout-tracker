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
