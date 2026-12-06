import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  // Ingen del-menu i testen, så kun "Kopiér link" vises
  await page.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, 'share', { value: undefined, configurable: true });
  });
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
});

test('"🔗 Del" kopierer et link, der tilføjer skabelonen i en anden app (#799)', async ({ page, browser }) => {
  const push = page.getByRole('article', { name: 'Skabelon Push' });
  await push.getByRole('button', { name: 'Del Push' }).click();
  const sheet = page.getByRole('dialog', { name: 'Del skabelon' });
  await expect(sheet).toContainText('Push – 5 øvelser, 15 sæt');
  await sheet.getByRole('button', { name: '📋 Kopiér link' }).click();
  await expect(sheet.getByRole('status')).toHaveText('✓ Link kopieret');
  const link = await page.evaluate(() => navigator.clipboard.readText());
  expect(link).toMatch(/#del=[A-Za-z0-9_-]+$/);

  // En ven med en helt ny app (ingen data) og uden "Push"
  const friend = await (await browser.newContext()).newPage();
  await friend.goto('/');
  await friend.evaluate(() => localStorage.clear());
  await friend.reload();
  const theirPush = friend.getByRole('article', { name: 'Skabelon Push' });
  await theirPush.getByRole('button', { name: '✕' }).click();
  await theirPush.getByRole('button', { name: 'Slet?' }).click();
  await expect(theirPush).toHaveCount(0);

  await friend.goto(link);
  const preview = friend.getByRole('dialog', { name: 'Delt skabelon' });
  await expect(preview.getByRole('heading', { name: 'Push' })).toBeVisible();
  await expect(preview).toContainText('5 øvelser · 15 sæt');
  const list = preview.getByRole('list', { name: 'Øvelser i den delte skabelon' });
  await expect(list.getByRole('listitem')).toHaveCount(5);
  await expect(list).toContainText('Bænkpres');
  await friend.screenshot({ path: 'test-results/share-template-preview.png' });
  await preview.getByRole('button', { name: 'Tilføj skabelon' }).click();
  await expect(preview).toHaveCount(0);
  await expect(friend.getByRole('article', { name: 'Skabelon Push' })).toBeVisible();
  expect(new URL(friend.url()).hash).toBe('');

  // En genindlæsning spørger ikke igen
  await friend.reload();
  await expect(friend.getByRole('article', { name: 'Skabelon Push' })).toBeVisible();
  await expect(friend.getByRole('dialog', { name: 'Delt skabelon' })).toHaveCount(0);
  await friend.context().close();
});

test('et ødelagt delelink viser "Linket kunne ikke læses" og tilføjer intet (#799)', async ({ page }) => {
  const before = await page.getByRole('article', { name: /^Skabelon / }).count();
  await page.goto('/#del=det-her-er-ikke-en-skabelon');
  const sheet = page.getByRole('dialog', { name: 'Delt skabelon' });
  await expect(sheet.getByRole('alert')).toHaveText('Linket kunne ikke læses.');
  await expect(sheet.getByRole('button', { name: 'Tilføj skabelon' })).toHaveCount(0);
  await sheet.getByRole('button', { name: 'OK' }).click();
  await expect(sheet).toHaveCount(0);
  await expect(page.getByRole('article', { name: /^Skabelon / })).toHaveCount(before);
});

test('"Vis QR-kode" viser delelinket som en QR-kode (#800)', async ({ page }) => {
  const push = page.getByRole('article', { name: 'Skabelon Push' });
  await push.getByRole('button', { name: 'Del Push' }).click();
  const sheet = page.getByRole('dialog', { name: 'Del skabelon' });
  await sheet.getByRole('button', { name: 'Vis QR-kode' }).click();
  const qr = sheet.getByRole('img', { name: 'QR-kode til skabelonen' });
  await expect(qr).toBeVisible();
  await expect(sheet.getByRole('button', { name: 'Vis QR-kode' })).toHaveCount(0);
  // Kvadratisk med hvid baggrund og mørke felter
  const box = await qr.boundingBox();
  expect(box && Math.abs(box.width - box.height)).toBeLessThan(1);
  expect(await qr.locator('rect').getAttribute('fill')).toBe('#fff');
  expect((await qr.locator('path').getAttribute('d'))?.length).toBeGreaterThan(100);
  await page.screenshot({ path: 'test-results/share-template-qr.png' });
});
