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

test('udfordringskort på startskærmen: fremskridt efter en træning og åbner Udfordringer (#542)', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  // Ingen kort for en ny bruger
  await expect(page.getByRole('region', { name: 'Udfordring' })).toHaveCount(0);

  await page.getByRole('navigation').getByRole('button', { name: /Profil/ }).click();
  await page.getByRole('region', { name: 'Udfordringer' }).getByRole('button', { name: 'Start 12 træninger på 30 dage' }).click();
  await page.getByRole('navigation').getByRole('button', { name: /Træning/ }).click();

  const card = page.getByRole('region', { name: 'Udfordring' }).getByRole('group', { name: 'Udfordring: 12 træninger på 30 dage' });
  await expect(card).toContainText('0 / 12');
  await expect(card).toContainText('30 dage tilbage');

  await page.getByRole('button', { name: 'Start Push' }).click();
  const bench = page.getByRole('article', { name: 'Bænkpres', exact: true });
  await bench.getByLabel('Vægt sæt 1').fill('60');
  await bench.getByLabel('Reps sæt 1').fill('5');
  await bench.getByRole('button', { name: 'Udført sæt 1' }).click();
  await page.getByRole('button', { name: 'Afslut' }).click();
  await page.getByRole('button', { name: 'Bekræft' }).click();
  await page.getByRole('region', { name: 'Opsummering' }).getByRole('button', { name: 'Luk' }).click();

  await expect(card).toContainText('1 / 12');
  await expect(card).toContainText('30 dage tilbage');
  await expect(card.getByRole('progressbar', { name: '1 af 12 træninger' })).toBeVisible();

  await card.getByText('🏁 12 træninger på 30 dage').click();
  await expect(page.getByRole('navigation').getByRole('button', { name: /Profil/ })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('region', { name: 'Udfordringer' })).toBeInViewport();

  await page.getByRole('navigation').getByRole('button', { name: /Træning/ }).click();
  await card.getByRole('button', { name: 'Se udfordringer ›' }).click();
  await expect(page.getByRole('region', { name: 'Udfordringer' })).toBeInViewport();
});

test('en klaret udfordring fejres på opsummeringen og vises under "Klarede udfordringer" (#543)', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.getByRole('navigation').getByRole('button', { name: /Profil/ }).click();
  const section = page.getByRole('region', { name: 'Udfordringer' });
  await section.getByRole('button', { name: '+ Lav din egen' }).click();
  const form = section.getByRole('group', { name: 'Ny udfordring' });
  await form.getByLabel(/Mål/).fill('1');
  await form.getByLabel('Antal dage').fill('7');
  await form.getByRole('button', { name: 'Start udfordring' }).click();
  await expect(section.getByRole('list', { name: 'Klarede udfordringer' })).toHaveCount(0);

  await page.getByRole('navigation').getByRole('button', { name: /Træning/ }).click();
  await page.getByRole('button', { name: 'Start Push' }).click();
  const bench = page.getByRole('article', { name: 'Bænkpres', exact: true });
  await bench.getByLabel('Vægt sæt 1').fill('60');
  await bench.getByLabel('Reps sæt 1').fill('5');
  await bench.getByRole('button', { name: 'Udført sæt 1' }).click();
  await page.getByRole('button', { name: 'Afslut' }).click();
  await page.getByRole('button', { name: 'Bekræft' }).click();

  const summary = page.getByRole('region', { name: 'Opsummering' });
  await expect(summary.getByRole('region', { name: 'Udfordring klaret' })).toContainText('🏁 Udfordring klaret: 1 træning på 7 dage');
  await page.screenshot({ path: 'test-results/challenge-summary.png' });
  await summary.getByRole('button', { name: 'Luk' }).click();

  await page.getByRole('navigation').getByRole('button', { name: /Profil/ }).click();
  await expect(section.getByRole('list', { name: 'Kørende udfordringer' })).toHaveCount(0);
  const done = section.getByRole('list', { name: 'Klarede udfordringer' });
  const today = await page.evaluate(() => new Date().toLocaleDateString('da-DK', { day: 'numeric', month: 'short', year: 'numeric' }));
  await expect(done.getByRole('listitem')).toHaveCount(1);
  await expect(done.getByRole('listitem')).toContainText('1 træning på 7 dage');
  await expect(done.getByRole('listitem')).toContainText(today);
  await done.scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/challenge-done.png' });

  // Overlever genindlæsning
  await page.reload();
  await page.getByRole('navigation').getByRole('button', { name: /Profil/ }).click();
  await expect(done.getByRole('listitem')).toHaveCount(1);
});
