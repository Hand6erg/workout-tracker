import { expect, test } from '@playwright/test';

const KEY = 'loeft-state-v1';

test.beforeEach(async ({ page }) => {
  await page.goto('./');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForFunction((key) => localStorage.getItem(key) !== null, KEY);
});

test('"+ Anden aktivitet": log en løbetur på 30 min, og den er gemt efter genindlæsning (#805)', async ({ page }) => {
  await page.getByRole('button', { name: '+ Anden aktivitet' }).click();
  const sheet = page.getByRole('dialog', { name: 'Anden aktivitet' });
  await expect(sheet).toBeVisible();

  // "Gem" er slået fra uden minutter
  const save = sheet.getByRole('button', { name: 'Gem' });
  await expect(save).toBeDisabled();
  await expect(sheet.getByRole('button', { name: '🏃 Løb' })).toHaveAttribute('aria-pressed', 'true');
  await expect(sheet.getByLabel('Dato')).toBeVisible();
  await expect(sheet.getByLabel('Note (valgfri)')).toBeVisible();

  await sheet.getByRole('button', { name: '30 minutter' }).click();
  await expect(sheet.getByLabel('Minutter', { exact: true })).toHaveValue('30');
  await sheet.getByLabel('Note (valgfri)').fill('Rolig tur');
  await expect(save).toBeEnabled();
  await save.click();

  await expect(sheet).toBeHidden();
  await expect(page.getByRole('status').filter({ hasText: 'Gemt: 🏃 Løb · 30 min' })).toBeVisible();

  await page.reload();
  const activities = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!).activities, KEY);
  expect(activities).toHaveLength(1);
  expect(activities[0]).toMatchObject({ kind: 'løb', minutes: 30, note: 'Rolig tur' });
});

test('"Anden aktivitet": en anden slags og egne minutter, og lukning gemmer intet (#805)', async ({ page }) => {
  await page.getByRole('button', { name: '+ Anden aktivitet' }).click();
  const sheet = page.getByRole('dialog', { name: 'Anden aktivitet' });
  await sheet.getByRole('button', { name: '⚽ Fodbold' }).click();
  await sheet.getByLabel('Minutter', { exact: true }).fill('0');
  await expect(sheet.getByRole('button', { name: 'Gem' })).toBeDisabled();
  await sheet.getByRole('button', { name: 'Luk' }).click();
  await expect(sheet).toBeHidden();

  await page.getByRole('button', { name: '+ Anden aktivitet' }).click();
  await sheet.getByRole('button', { name: '⚽ Fodbold' }).click();
  await sheet.getByLabel('Minutter', { exact: true }).fill('75');
  await sheet.getByRole('button', { name: 'Gem' }).click();
  const activities = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!).activities, KEY);
  expect(activities).toMatchObject([{ kind: 'fodbold', minutes: 75 }]);
});

test('en løbetur står i Historik-kalenderen og listen, og kan rettes og slettes (#806)', async ({ page }) => {
  await page.getByRole('button', { name: '+ Anden aktivitet' }).click();
  const sheet = page.getByRole('dialog', { name: 'Anden aktivitet' });
  await sheet.getByRole('button', { name: '30 minutter' }).click();
  await sheet.getByRole('button', { name: 'Gem' }).click();

  await page.getByRole('button', { name: 'Historik' }).click();
  // Kalenderdagen har aktiviteten, og listen har en række med den
  const day = page.locator('.calendar').getByRole('button', { name: /Løb 30 min/ });
  await expect(day).toBeVisible();
  await expect(page.locator('.calendar')).toContainText('0 træninger');
  const row = page.getByRole('button', { name: 'Aktivitet Løb, 30 min' });
  await expect(row).toBeVisible();

  // Ret til 45 minutter fra listen
  await row.click();
  const edit = page.getByRole('dialog', { name: 'Ret aktivitet' });
  await expect(edit.getByLabel('Minutter', { exact: true })).toHaveValue('30');
  await edit.getByRole('button', { name: '45 minutter' }).click();
  await edit.getByRole('button', { name: 'Gem' }).click();
  await expect(edit).toBeHidden();
  await expect(page.getByRole('button', { name: 'Aktivitet Løb, 45 min' })).toBeVisible();

  // Åbn fra kalenderen og slet (to tryk)
  await page.locator('.calendar').getByRole('button', { name: /Løb 45 min/ }).click();
  await edit.getByRole('button', { name: 'Slet aktivitet' }).click();
  await edit.getByRole('button', { name: 'Tryk igen for at slette' }).click();
  await expect(edit).toBeHidden();
  await expect(page.getByRole('button', { name: /^Aktivitet / })).toHaveCount(0);
  const activities = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!).activities, KEY);
  expect(activities).toEqual([]);
});

test('"Tæl aktiviteter med" i Profil: en løbetur tæller i ugemålet og ugeplanen kun når den er slået til (#807)', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate((key) => {
    const s = JSON.parse(localStorage.getItem(key)!);
    s.weeklyGoal = 1;
    s.trainingDays = [0, 1, 2, 3, 4, 5, 6];
    localStorage.setItem(key, JSON.stringify(s));
  }, KEY);
  await page.reload();
  await page.getByRole('button', { name: '+ Anden aktivitet' }).click();
  const sheet = page.getByRole('dialog', { name: 'Anden aktivitet' });
  await sheet.getByRole('button', { name: '30 minutter' }).click();
  await sheet.getByRole('button', { name: 'Gem' }).click();
  await expect(sheet).toBeHidden();

  // Slået fra: dagen tæller ikke i ugeplanen
  const plan = page.getByRole('region', { name: 'Ugeplan' });
  await expect(plan).toContainText('0 af 7 planlagte træninger');

  await page.getByRole('navigation').getByRole('button', { name: /Profil/ }).click();
  const streak = page.getByRole('region', { name: 'Stime' });
  await expect(streak).toContainText('0 af 1 træning denne uge');
  const section = page.getByRole('region', { name: 'Andre aktiviteter' });
  await expect(section).toContainText('1 aktivitet · 30 min de seneste 4 uger');
  const toggle = section.getByLabel('Tæl aktiviteter med i ugemål og stime');
  await expect(toggle).not.toBeChecked();

  await toggle.check();
  await expect(streak).toContainText('1 af 1 træning denne uge ✓');
  await expect(streak).toContainText('1 uge i træk');
  await section.screenshot({ path: 'test-results/activities-profile.png' });

  // Ugeplanen på startskærmen viser dagen med løbeikonet
  await page.getByRole('navigation').getByRole('button', { name: /Træning/ }).click();
  await expect(plan).toContainText('1 af 7 planlagte træninger');
  await expect(plan.getByLabel(/anden aktivitet/)).toHaveCount(1);
  await expect(plan.getByLabel(/anden aktivitet/)).toContainText('🏃');
  await plan.screenshot({ path: 'test-results/activities-weekplan.png' });

  // Indstillingen er gemt
  await page.reload();
  expect(await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!).activitiesCount, KEY)).toBe(true);
});
