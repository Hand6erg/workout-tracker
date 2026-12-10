import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('./');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
});

const pad = (n: number) => String(n).padStart(2, '0');
const dayFmt = new Intl.DateTimeFormat('da-DK', { day: 'numeric', month: 'long' });

test('"+ Tilføj tidligere træning" adds a past workout from a template on a chosen date (#638)', async ({ page }) => {
  await page.getByRole('navigation').getByRole('button', { name: /Historik/ }).click();
  await page.getByRole('button', { name: '+ Tilføj tidligere træning' }).click();
  const sheet = page.getByRole('dialog', { name: 'Tilføj tidligere træning' });
  await expect(sheet.getByRole('button', { name: 'Tom træning' })).toBeVisible();
  await page.setViewportSize({ width: 360, height: 800 });
  await page.screenshot({ path: 'test-results/past-workout-sheet.png' });
  await sheet.getByRole('button', { name: 'Push', exact: true }).click();

  const editor = page.getByRole('region', { name: 'Tidligere træning' });
  await expect(editor).toBeVisible();
  // Defaults: yesterday, the current hour, 60 minutes
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  await expect(editor.getByLabel('Dato')).toHaveValue(ymd(yesterday));
  await expect(editor.getByLabel('Varighed (min)')).toHaveValue('60');
  await expect(editor.getByRole('button', { name: 'Gem' })).toBeDisabled();
  await expect(editor.getByText('Udfyld mindst ét sæt for at gemme træningen.')).toBeVisible();

  // Move it to three days ago, but stay in this month so the calendar shows it
  const day = new Date();
  day.setDate(day.getDate() > 3 ? day.getDate() - 3 : day.getDate() - 1);
  day.setHours(10, 0, 0, 0);
  await editor.getByLabel('Dato').fill(ymd(day));
  await editor.getByLabel('Starttid').fill('10:00');
  const bench = editor.getByRole('article', { name: 'Bænkpres', exact: true });
  await bench.getByLabel('Vægt sæt 1').fill('80');
  await bench.getByLabel('Reps sæt 1').fill('8');
  await page.screenshot({ path: 'test-results/past-workout-editor.png' });
  await editor.getByRole('button', { name: 'Gem' }).click();
  await expect(editor).toHaveCount(0);

  const months = ['jan', 'feb', 'mar', 'apr', 'maj', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];
  await expect(page.getByRole('status').filter({ hasText: `Træning tilføjet ${day.getDate()}. ${months[day.getMonth()]}` })).toBeVisible();
  await page.screenshot({ path: 'test-results/past-workout-added.png' });
  const card = page.getByRole('button', { name: 'Træning Push' });
  await expect(card).toHaveCount(1);
  await expect(card).toContainText('1 × Bænkpres');
  await expect(page.getByRole('button', { name: `${dayFmt.format(day)}: Push` })).toBeVisible();

  // Survives a reload
  await page.reload();
  await page.getByRole('navigation').getByRole('button', { name: /Historik/ }).click();
  await expect(page.getByRole('button', { name: 'Træning Push' })).toHaveCount(1);
});

test('"Annullér" on a past workout adds nothing (#638)', async ({ page }) => {
  await page.getByRole('navigation').getByRole('button', { name: /Historik/ }).click();
  await page.getByRole('button', { name: '+ Tilføj tidligere træning' }).click();
  await page.getByRole('dialog', { name: 'Tilføj tidligere træning' }).getByRole('button', { name: 'Tom træning' }).click();
  const editor = page.getByRole('region', { name: 'Tidligere træning' });
  await editor.getByRole('button', { name: '+ Tilføj øvelser' }).click();
  const picker = page.getByRole('dialog', { name: 'Tilføj øvelser' });
  await picker.getByPlaceholder('Søg efter øvelse').fill('bænkpres');
  await picker.getByRole('button', { name: /^Bænkpres/ }).first().click();
  await picker.getByRole('button', { name: 'Tilføj (1)' }).click();
  await editor.getByLabel('Vægt sæt 1').fill('60');
  await editor.getByLabel('Reps sæt 1').fill('10');
  await editor.getByRole('button', { name: 'Annullér' }).click();
  await expect(editor).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Træning / })).toHaveCount(0);
  await expect(page.getByText(/Træning tilføjet/)).toHaveCount(0);
});
