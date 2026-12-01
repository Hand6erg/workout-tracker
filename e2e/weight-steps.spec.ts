import { expect, test, type Page } from '@playwright/test';

async function openExercise(page: Page, name: string) {
  await page.getByRole('navigation').getByRole('button', { name: /Øvelser/ }).click();
  await page.getByRole('button', { name: new RegExp(`^${name}`) }).first().click();
  return page.getByRole('dialog', { name });
}

test('"Vægtspring" på en håndvægtsøvelse: forslag 2 kg, eget valg huskes, "Brug forslaget" nulstiller (#438)', async ({ page }) => {
  await page.goto('./');
  await page.evaluate(() => localStorage.clear());
  await page.reload();

  let detail = await openExercise(page, 'Biceps curl');
  let step = detail.getByRole('region', { name: 'Vægtspring' });
  await expect(step).toContainText('2 kg (forslag til håndvægt)');
  await expect(step.getByRole('button', { name: /Brug forslaget/ })).toBeDisabled();

  await step.getByRole('button', { name: '2,5 kg' }).click();
  await expect(step).toContainText('2,5 kg (dit eget)');

  await page.reload();
  detail = await openExercise(page, 'Biceps curl');
  step = detail.getByRole('region', { name: 'Vægtspring' });
  await expect(step).toContainText('2,5 kg (dit eget)');
  await expect(step.getByRole('button', { name: '2,5 kg' })).toHaveAttribute('aria-pressed', 'true');

  await step.getByRole('button', { name: 'Brug forslaget (2 kg)' }).click();
  await expect(step).toContainText('2 kg (forslag til håndvægt)');

  // Eget spring i feltet
  await step.getByLabel('Eget vægtspring (kg)').fill('1,25');
  await expect(step).toContainText('1,25 kg (dit eget)');
});

test('procenttabellen for en maskine med spring 5 kg viser kun hele 5 kg (#438)', async ({ page }) => {
  await page.goto('./');
  await page.evaluate(() => localStorage.clear());
  await page.reload();

  const detail = await openExercise(page, 'Benpres');
  await expect(detail.getByRole('region', { name: 'Vægtspring' })).toContainText('5 kg (forslag til maskine)');
  const table = detail.getByRole('region', { name: 'Procenttabel' });
  await table.getByRole('button', { name: /Procenttabel/ }).click();
  await table.getByLabel('Testet 1RM (kg)').fill('133');
  await expect(table).toContainText('afrundet til 5 kg');
  const rows = table.getByRole('button', { name: / % – / });
  await expect(rows).toHaveCount(10);
  for (const label of await rows.evaluateAll((els) => els.map((e) => e.getAttribute('aria-label') ?? ''))) {
    const kg = Number(label.split('– ')[1].replace(' kg', '').replace(',', '.'));
    expect(kg % 5, label).toBe(0);
  }
  await expect(table.getByRole('button', { name: '95 % – 125 kg' })).toBeVisible();
  // Ingen skiver pr. side for en maskine
  await table.getByRole('button', { name: '95 % – 125 kg' }).click();
  await expect(table).not.toContainText('pr. side');
});
