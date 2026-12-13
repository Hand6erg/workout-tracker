import { expect, test, type Page } from '@playwright/test';

async function openProfile(page: Page) {
  await page.getByRole('navigation').getByRole('button', { name: /Profil/ }).click();
}

test('skån "Knæ" med en note i Profil – står på listen, overlever reload, og "Rask igen" fjerner den (#813)', async ({ page }) => {
  await page.goto('./');
  await openProfile(page);
  const section = page.getByRole('region', { name: 'Skånes' });
  await section.getByRole('button', { name: '+ Skån noget' }).click();
  const form = section.getByRole('group', { name: 'Skån noget' });
  await form.getByRole('combobox', { name: /Kropsdel/ }).selectOption('Knæ');
  await form.getByLabel('Note (valgfri)').fill('Ondt ved dybe squats');
  await form.getByRole('button', { name: 'Gem' }).click();

  const list = section.getByRole('list', { name: 'Det skåner du' });
  await expect(list).toContainText('Knæ');
  await expect(list).toContainText('Ondt ved dybe squats');
  await expect(list).toContainText('ingen slutdato');

  await page.reload();
  await openProfile(page);
  const row = list.getByRole('listitem').filter({ hasText: 'Knæ' });
  await expect(row).toHaveCount(1);
  await row.getByRole('button', { name: 'Rask igen: Knæ' }).click();
  await row.getByRole('button', { name: 'Tryk igen' }).click();
  await expect(list).toHaveCount(0);
});

test('en slutdato vises som "til …" (#813)', async ({ page }) => {
  await page.goto('./');
  await openProfile(page);
  const section = page.getByRole('region', { name: 'Skånes' });
  await section.getByRole('button', { name: '+ Skån noget' }).click();
  const form = section.getByRole('group', { name: 'Skån noget' });
  await form.getByRole('button', { name: 'Øvelse' }).click();
  await form.getByRole('combobox').selectOption({ label: 'Dødløft' });
  const d = new Date(Date.now() + 7 * 86_400_000);
  const v = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  await form.getByLabel('Sidste dag (valgfri)').fill(v);
  await form.getByRole('button', { name: 'Gem' }).click();
  const row = section.getByRole('list', { name: 'Det skåner du' }).getByRole('listitem').filter({ hasText: 'Dødløft' });
  await expect(row).toContainText(`til ${d.getDate()}.`);
});

test('"Skån øvelsen" på Bænkpres-siden dukker op i Profil (#813)', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('navigation').getByRole('button', { name: /Øvelser/ }).click();
  await page.getByRole('button', { name: /^Bænkpres/ }).first().click();
  const detail = page.getByRole('dialog', { name: 'Bænkpres' });
  await detail.getByRole('button', { name: /Skån øvelsen/ }).click();
  await expect(detail.getByRole('button', { name: 'Skånes – Rask igen' })).toBeVisible();
  await detail.getByRole('button', { name: 'Luk' }).click();

  await openProfile(page);
  await expect(page.getByRole('list', { name: 'Det skåner du' })).toContainText('Bænkpres');

  await page.getByRole('navigation').getByRole('button', { name: /Øvelser/ }).click();
  await page.getByRole('button', { name: /^Bænkpres/ }).first().click();
  await page.getByRole('dialog', { name: 'Bænkpres' }).getByRole('button', { name: 'Skånes – Rask igen' }).click();
  await expect(page.getByRole('dialog', { name: 'Bænkpres' }).getByRole('button', { name: /Skån øvelsen/ })).toBeVisible();
});

async function spareArea(page: Page, area: string) {
  await openProfile(page);
  const section = page.getByRole('region', { name: 'Skånes' });
  await section.getByRole('button', { name: '+ Skån noget' }).click();
  await section.getByRole('group', { name: 'Skån noget' }).getByRole('combobox', { name: /Kropsdel/ }).selectOption(area);
  await section.getByRole('button', { name: 'Gem' }).click();
  await page.getByRole('navigation').getByRole('button', { name: /Træning/ }).click();
}

test('med "Knæ" skånet får Squat et flag i Ben-træningen, "Spring over" fjerner en øvelse, og skabelonen er uændret (#814)', async ({ page }) => {
  await page.goto('./');
  await spareArea(page, 'Knæ');
  await page.getByRole('button', { name: 'Start Ben' }).click();
  const workout = page.getByRole('region', { name: 'Aktiv træning' });
  const flag = workout.getByRole('group', { name: 'Skånes: Squat' });
  await expect(flag).toContainText('🩹 Skånes (Knæ)');
  // Exercises the knee doesn't affect get no flag
  await expect(workout.getByRole('group', { name: 'Skånes: Rumænsk dødløft' })).toHaveCount(0);
  // "Andre" opens the normal swap picker
  await flag.getByRole('button', { name: 'Andre øvelser i stedet for Squat' }).click();
  await expect(page.getByRole('dialog', { name: 'Byt øvelse' })).toBeVisible();
  await page.getByRole('dialog', { name: 'Byt øvelse' }).getByRole('button', { name: 'Luk' }).click();

  await workout.getByRole('group', { name: 'Skånes: Benpres' }).getByRole('button', { name: 'Spring Benpres over' }).click();
  await expect(workout.getByRole('article', { name: 'Benpres', exact: true })).toHaveCount(0);
  await expect(workout.getByRole('article', { name: 'Squat', exact: true })).toHaveCount(1);

  // The template is unchanged: a new session of "Ben" starts with Benpres again
  await workout.getByRole('button', { name: 'Annullér træning' }).click();
  await workout.getByRole('button', { name: 'Tryk igen for at bekræfte' }).click();
  await page.getByRole('button', { name: 'Start Ben' }).click();
  await expect(workout.getByRole('article', { name: 'Benpres', exact: true })).toHaveCount(1);
});

test('"Byt til …" bytter en skånet øvelse til et sikkert alternativ, der ikke allerede er i træningen (#814)', async ({ page }) => {
  await page.goto('./');
  await spareArea(page, 'Håndled');
  await page.getByRole('button', { name: 'Start Push' }).click();
  const workout = page.getByRole('region', { name: 'Aktiv træning' });
  const flag = workout.getByRole('group', { name: 'Skånes: Bænkpres' });
  await expect(flag).toContainText('🩹 Skånes (Håndled)');
  const swapBtn = flag.getByRole('button', { name: /^Byt til / });
  await expect(swapBtn).toHaveText('Byt til Kabel flyes');
  await swapBtn.click();
  await expect(workout.getByRole('article', { name: 'Bænkpres', exact: true })).toHaveCount(0);
  await expect(workout.getByRole('article', { name: 'Kabel flyes', exact: true })).toHaveCount(1);
  await expect(workout.getByRole('group', { name: 'Skånes: Kabel flyes' })).toHaveCount(0);
});
