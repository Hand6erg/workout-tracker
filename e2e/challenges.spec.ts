import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
});

test('"Udfordringer" i Profil: start en indbygget og lav din egen, og stop den (#541)', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.getByRole('navigation').getByRole('button', { name: /Profil/ }).click();
  const section = page.getByRole('region', { name: 'Udfordringer' });

  await section.getByRole('button', { name: 'Start 12 træninger på 30 dage' }).click();
  const running = section.getByRole('list', { name: 'Kørende udfordringer' });
  const preset = running.getByRole('listitem', { name: 'Udfordring: 12 træninger på 30 dage' });
  await expect(preset).toContainText('0 / 12');
  await expect(preset).toContainText('30 dage tilbage');
  await expect(preset.getByRole('progressbar', { name: 'Fremskridt: 12 træninger på 30 dage' })).toBeVisible();
  await expect(section.getByRole('button', { name: 'Start 12 træninger på 30 dage' })).toBeDisabled();

  await section.getByRole('button', { name: '+ Lav din egen' }).click();
  const form = section.getByRole('group', { name: 'Ny udfordring' });
  await form.getByLabel('Hvad tæller?').selectOption('reps');
  await expect(form.getByLabel('Øvelse', { exact: true })).toHaveValue('pullup');
  await expect(form.getByRole('button', { name: 'Start udfordring' })).toBeDisabled();
  await form.getByLabel(/Mål/).fill('50');
  await form.getByLabel('Antal dage').fill('14');
  await form.getByRole('button', { name: 'Start udfordring' }).click();
  await expect(form).toBeHidden();

  const own = running.getByRole('listitem', { name: 'Udfordring: 50 × Pull-up på 14 dage' });
  await expect(own).toContainText('0 / 50');
  await expect(own).toContainText('14 dage tilbage');

  // Overlever genindlæsning
  await page.reload();
  await page.getByRole('navigation').getByRole('button', { name: /Profil/ }).click();
  await expect(own).toBeVisible();

  // Stop kræver to tryk
  await own.getByRole('button', { name: 'Stop udfordring: 50 × Pull-up på 14 dage' }).click();
  await expect(own).toBeVisible();
  await own.getByRole('button', { name: /Tryk igen/ }).click();
  await expect(own).toBeHidden();
  await expect(preset).toBeVisible();
});
