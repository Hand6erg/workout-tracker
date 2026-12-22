import { expect, test } from '@playwright/test';
import { seedState } from './seed';

const CSV = [
  'Date,Workout Name,Duration,Exercise Name,Set Order,Weight,Reps,Distance,Seconds',
  '2025-01-03 17:30:00,Push dag,1h,Bench Press (Barbell),1,100,5,0,0',
  '2025-01-03 17:30:00,Push dag,1h,Bench Press (Barbell),2,102.5,3,0,0',
  '2025-01-03 17:30:00,Push dag,1h,Zercher Carry,1,0,0,40,0',
  '2025-01-05 09:00:00,Ben dag,45m,Squat (Barbell),1,120,3,0,0',
].join('\n');

const file = (text: string) => ({ name: 'eksport.csv', mimeType: 'text/csv', buffer: Buffer.from(text) });

test.beforeEach(async ({ page }) => {
  await seedState(page, null);
  await page.goto('/');
});

test('importerer træninger fra en anden apps CSV med forhåndsvisning (#474)', async ({ page }) => {
  await page.getByRole('navigation').getByRole('button', { name: /Profil/ }).click();
  await expect(page.getByRole('button', { name: 'Importér fra anden app' })).toBeVisible();
  const input = page.getByLabel('CSV-fil fra anden app');

  // Forkert fil giver en forklaring på dansk
  await input.setInputFiles(file('foo,bar\n1,2'));
  await expect(page.getByRole('status')).toContainText('Filen mangler kolonnerne');

  await input.setInputFiles(file(CSV));
  const sheet = page.getByRole('dialog', { name: 'Importér træninger' });
  await expect(sheet.getByTestId('import-preview')).toContainText('2 træninger · 4 sæt · fra 3. jan');
  await expect(sheet).toContainText('2 øvelser genkendt');
  await expect(sheet).toContainText('1 ny øvelse oprettes som egne øvelser');
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'test-results/import-preview.png' });
  await sheet.getByRole('button', { name: 'Importér' }).click();
  await expect(sheet).toBeHidden();
  await expect(page.getByRole('status')).toHaveText('2 træninger importeret');
  await expect(page.getByTestId('total-workouts')).toHaveText('2');

  await page.getByRole('navigation').getByRole('button', { name: /Historik/ }).click();
  const push = page.getByRole('button', { name: /^Træning Push dag/ });
  await expect(push).toContainText('Bænkpres');
  await expect(push).toContainText('Zercher Carry');
  await expect(page.getByRole('button', { name: /^Træning Ben dag/ })).toContainText('Squat');

  // Samme fil igen: intet nyt og ingen dubletter
  await page.getByRole('navigation').getByRole('button', { name: /Profil/ }).click();
  await page.getByLabel('CSV-fil fra anden app').setInputFiles(file(CSV));
  await expect(sheet.getByTestId('import-preview')).toContainText('Intet nyt at importere – alle 2 træninger i filen ligger allerede i Løft.');
  await expect(sheet.getByRole('button', { name: 'Importér' })).toHaveCount(0);
  await sheet.getByRole('button', { name: 'Luk', exact: true }).last().click();
  await expect(page.getByTestId('total-workouts')).toHaveText('2');
  const width = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(width).toBeLessThanOrEqual(0);
});

test('vælg selv øvelsen til et ukendt navn, og næste import husker det (#475)', async ({ page }) => {
  const one = ['Date,Workout Name,Exercise Name,Set Order,Weight,Reps', '2025-02-01 10:00:00,Bryst,Flat Bench BB,1,80,8', '2025-02-01 10:00:00,Bryst,Flat Bench BB,2,80,7'].join('\n');
  const two = ['Date,Workout Name,Exercise Name,Set Order,Weight,Reps', '2025-02-08 10:00:00,Bryst igen,Flat Bench BB,1,82.5,8'].join('\n');
  await page.getByRole('navigation').getByRole('button', { name: /Øvelser/ }).click();
  const before = await page.getByRole('button', { name: /^Flat Bench BB/ }).count();
  expect(before).toBe(0);

  await page.getByRole('navigation').getByRole('button', { name: /Profil/ }).click();
  await page.getByLabel('CSV-fil fra anden app').setInputFiles(file(one));
  const sheet = page.getByRole('dialog', { name: 'Importér træninger' });
  await expect(sheet).toContainText('1 ny øvelse oprettes som egne øvelser');
  const names = sheet.getByRole('list', { name: 'Øvelser i filen' });
  await expect(names.getByRole('button', { name: 'Flat Bench BB → Ny egen øvelse' })).toBeVisible();
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'test-results/import-names.png' });
  await names.getByRole('button', { name: /^Flat Bench BB/ }).click();

  const picker = sheet.getByRole('region', { name: 'Vælg øvelse til Flat Bench BB' });
  await picker.getByLabel('Søg efter øvelse').fill('bænk');
  await page.screenshot({ path: 'test-results/import-pick.png' });
  await picker.getByRole('button', { name: /^Bænkpres (Bryst|Ryg|Ben|Skuldre|Arme|Mave)/ }).click();
  await expect(names.getByRole('button', { name: 'Flat Bench BB → Bænkpres' })).toBeVisible();
  await expect(sheet).toContainText('1 øvelse genkendt');
  await expect(sheet).not.toContainText('oprettes som egne øvelser');
  await sheet.getByRole('button', { name: 'Importér', exact: true }).click();
  await expect(page.getByRole('status')).toHaveText('1 træning importeret');

  await page.getByRole('navigation').getByRole('button', { name: /Historik/ }).click();
  await expect(page.getByRole('button', { name: /^Træning Bryst/ })).toContainText('Bænkpres');
  await page.getByRole('navigation').getByRole('button', { name: /Øvelser/ }).click();
  await expect(page.getByRole('button', { name: /^Flat Bench BB/ })).toHaveCount(0);

  // Anden fil med samme navn matches automatisk
  await page.getByRole('navigation').getByRole('button', { name: /Profil/ }).click();
  await page.getByLabel('CSV-fil fra anden app').setInputFiles(file(two));
  await expect(names.getByRole('button', { name: 'Flat Bench BB → Bænkpres' })).toBeVisible();
  await expect(sheet).toContainText('1 øvelse genkendt');
  const width = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(width).toBeLessThanOrEqual(0);
});
