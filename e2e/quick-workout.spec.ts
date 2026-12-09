import { expect, test } from '@playwright/test';

const KEY = 'loeft-state-v1';

test.beforeEach(async ({ page }) => {
  await page.goto('./');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForFunction((key) => localStorage.getItem(key) !== null, KEY);
  // Én tidligere træning med squat 100 × 5, så sættene kan udfyldes fra sidste gang
  await page.evaluate((key) => {
    const state = JSON.parse(localStorage.getItem(key)!);
    const at = Date.now() - 3 * 86_400_000;
    state.history = [
      {
        id: 'w1',
        name: 'Ben',
        startedAt: at,
        finishedAt: at + 3_600_000,
        exercises: [{ id: 'e1', exerciseId: 'squat', sets: [{ id: 's1', weight: '100', reps: '5', rpe: '', done: true }] }],
      },
    ];
    localStorage.setItem(key, JSON.stringify(state));
  }, KEY);
  await page.reload();
});

const LEG_EXERCISES = ['Squat', 'Rumænsk dødløft', 'Benpres', 'Lunges', 'Leg curl', 'Leg extension', 'Lægløft'];

test('"Lav en træning" med 30 min + Ben viser kun benøvelser og starter træningen (#596)', async ({ page }) => {
  await page.getByRole('button', { name: 'Lav en træning' }).click();
  const sheet = page.getByRole('dialog', { name: 'Lav en træning' });
  await sheet.getByRole('group', { name: 'Tid' }).getByRole('button', { name: '30 min' }).click();
  await sheet.getByRole('group', { name: 'Muskelgrupper' }).getByRole('button', { name: 'Ben' }).click();

  const plan = sheet.getByRole('region', { name: 'Din træning' });
  await expect(plan).toContainText('Ben – 30 min');
  await expect(plan).toContainText(/ca\. \d+ min/);
  const names = await plan.locator('li > span:first-child').allTextContents();
  expect(names.length).toBeGreaterThanOrEqual(2);
  for (const n of names) expect(LEG_EXERCISES).toContain(n);
  expect(names[0]).toBe('Squat');
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'test-results/quick-workout-sheet.png' });

  await sheet.getByRole('button', { name: 'Start træningen' }).click();
  const workout = page.getByRole('region', { name: 'Aktiv træning' });
  await expect(workout).toBeVisible();
  for (const n of names) await expect(workout.getByRole('article', { name: n })).toBeVisible();
  const squat = workout.getByRole('article', { name: 'Squat' });
  await expect(squat.getByLabel('Vægt sæt 3')).toBeVisible();
  await expect(squat.getByLabel('Vægt sæt 1')).toHaveAttribute('placeholder', '100');
  await page.screenshot({ path: 'test-results/quick-workout-started.png' });
});

test('uden muskelgruppe er "Start træningen" slået fra med en hjælpetekst (#596)', async ({ page }) => {
  await page.getByRole('button', { name: 'Lav en træning' }).click();
  const sheet = page.getByRole('dialog', { name: 'Lav en træning' });
  await expect(sheet.getByRole('status')).toHaveText('Vælg mindst én muskelgruppe');
  await expect(sheet.getByRole('button', { name: 'Start træningen' })).toBeDisabled();
  await sheet.getByRole('button', { name: 'Bryst' }).click();
  await expect(sheet.getByRole('button', { name: 'Start træningen' })).toBeEnabled();
});

test('"Lav en træning" er skjult under en kørende træning (#596)', async ({ page }) => {
  await page.getByRole('button', { name: 'Start tom træning' }).click();
  await page.getByRole('button', { name: 'Minimér' }).click();
  await expect(page.getByRole('button', { name: 'Lav en træning' })).toHaveCount(0);
});

test('"Byt" skifter én øvelse, og "Gem som skabelon" lægger planen på startskærmen (#597)', async ({ page }) => {
  await page.getByRole('button', { name: 'Lav en træning' }).click();
  const sheet = page.getByRole('dialog', { name: 'Lav en træning' });
  await sheet.getByRole('button', { name: '45 min' }).click();
  await sheet.getByRole('button', { name: 'Ben' }).click();
  const plan = sheet.getByRole('region', { name: 'Din træning' });
  const before = await plan.locator('li > span:first-child').allTextContents();
  expect(before[0]).toBe('Squat');

  await plan.getByRole('button', { name: 'Byt Squat' }).click();
  const after = await plan.locator('li > span:first-child').allTextContents();
  expect(after[0]).not.toBe('Squat');
  expect(LEG_EXERCISES).toContain(after[0]);
  expect(after.slice(1)).toEqual(before.slice(1));
  expect(new Set(after).size).toBe(after.length);

  await plan.getByRole('button', { name: 'Ny plan' }).click();
  const rerolled = await plan.locator('li > span:first-child').allTextContents();
  expect(rerolled.length).toBeGreaterThan(0);
  expect(rerolled).not.toEqual(after);

  await plan.getByRole('button', { name: 'Gem som skabelon' }).click();
  await expect(plan.getByLabel('Navn på skabelonen')).toHaveValue('Ben – 45 min');
  await plan.getByLabel('Navn på skabelonen').fill('Mine ben');
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'test-results/quick-workout-save.png' });
  await plan.getByRole('button', { name: 'Gem skabelon' }).click();
  await expect(sheet).toHaveCount(0);
  await expect(page.getByRole('article', { name: 'Skabelon Mine ben' })).toBeVisible();

  // Sidste valg huskes, også efter genindlæsning
  await page.reload();
  await page.getByRole('button', { name: 'Lav en træning' }).click();
  await expect(sheet.getByRole('button', { name: '45 min' })).toHaveAttribute('aria-pressed', 'true');
  await expect(sheet.getByRole('button', { name: 'Ben', exact: true })).toHaveAttribute('aria-pressed', 'true');
});
