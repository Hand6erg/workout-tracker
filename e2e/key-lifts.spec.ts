import { expect, test, type Page } from '@playwright/test';

async function openExercise(page: Page, name: string) {
  await page.getByRole('navigation').getByRole('button', { name: /Øvelser/ }).click();
  await page.getByRole('button', { name: new RegExp(`^${name}`) }).first().click();
  return page.getByRole('dialog', { name });
}

test('fastgør Squat på forsiden fra øvelsessiden – huskes efter genindlæsning (#684)', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('./');
  let detail = await openExercise(page, 'Squat');
  await detail.getByRole('button', { name: /Fastgør på forsiden/ }).click();
  await expect(detail.getByRole('button', { name: 'Fjern fra forsiden' })).toBeVisible();
  await page.screenshot({ path: 'test-results/key-lift-pin.png' });

  await page.reload();
  detail = await openExercise(page, 'Squat');
  const unpin = detail.getByRole('button', { name: 'Fjern fra forsiden' });
  await expect(unpin).toBeVisible();
  await unpin.click();
  await expect(detail.getByRole('button', { name: /Fastgør på forsiden/ })).toBeEnabled();
});

test('med 3 fastgjorte løft er knappen slået fra på en 4. øvelse, med en forklaring (#684)', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('./');
  for (const name of ['Squat', 'Bænkpres', 'Dødløft']) {
    const detail = await openExercise(page, name);
    await detail.getByRole('button', { name: /Fastgør på forsiden/ }).click();
    await expect(detail.getByRole('button', { name: 'Fjern fra forsiden' })).toBeVisible();
    await detail.getByRole('button', { name: 'Luk' }).click();
  }
  const detail = await openExercise(page, 'Roning');
  await expect(detail.getByRole('button', { name: /Fastgør på forsiden/ })).toBeDisabled();
  await expect(detail.getByText('Du kan fastgøre op til 3 løft')).toBeVisible();
  await page.screenshot({ path: 'test-results/key-lift-full.png' });
});

test('tidsøvelser har ingen fastgør-knap (#684)', async ({ page }) => {
  await page.goto('./');
  const detail = await openExercise(page, 'Planke');
  await expect(detail.getByRole('heading', { name: 'Planke' })).toBeVisible();
  await expect(detail.getByRole('button', { name: /Fastgør på forsiden/ })).toHaveCount(0);
});
