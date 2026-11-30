import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
});

test('"Pauser" i Profil: en pause over en tom uge holder stimen, og sletning fjerner den igen (#431)', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  // Træning i denne uge og uge 1, 3 og 4 tilbage – uge 2 er tom. Mål: 1 træning pr. uge.
  const week2 = await page.evaluate(() => {
    const key = 'loeft-state-v1';
    const s = JSON.parse(localStorage.getItem(key)!);
    const day = 24 * 3600 * 1000;
    s.weeklyGoal = 1;
    s.history = [0, 1, 3, 4].map((k) => ({
      id: `w${k}`,
      name: 'Træning',
      startedAt: Date.now() - 7 * k * day,
      finishedAt: Date.now() - 7 * k * day + 3600 * 1000,
      exercises: [],
    }));
    localStorage.setItem(key, JSON.stringify(s));
    const d = new Date(Date.now() - 14 * day);
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    const iso = (x: Date) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
    const sunday = new Date(d);
    sunday.setDate(d.getDate() + 6);
    return { from: iso(d), to: iso(sunday) };
  });
  await page.reload();
  await page.getByRole('navigation').getByRole('button', { name: /Profil/ }).click();
  const streak = page.getByRole('region', { name: 'Stime' });
  await expect(streak).toContainText('2 uger i træk');
  await expect(streak).not.toContainText('pauseuge');

  const section = page.getByRole('region', { name: 'Pauser' });
  await section.getByRole('button', { name: '+ Tilføj pause' }).click();
  const form = section.getByRole('group', { name: 'Ny pause' });
  await expect(form.getByRole('button', { name: /Ferie/ })).toHaveAttribute('aria-pressed', 'true');
  // "Til" før "Fra" kan ikke gemmes
  await form.getByLabel('Fra').fill(week2.to);
  await form.getByLabel('Til').fill(week2.from);
  await expect(form.getByRole('button', { name: 'Gem pause' })).toBeDisabled();
  await expect(form.getByText('"Til" skal være samme dag som "Fra" eller senere')).toBeVisible();
  await form.getByLabel('Fra').fill(week2.from);
  await form.getByLabel('Til').fill(week2.to);
  await form.getByRole('button', { name: /Syg/ }).click();
  await form.getByRole('button', { name: 'Gem pause' }).click();

  await expect(streak).toContainText('4 uger i træk');
  await expect(streak).toContainText('inkl. 1 pauseuge');
  const row = section.getByRole('listitem');
  await expect(row).toHaveCount(1);
  await expect(row).toContainText('🤒 Syg ·');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await streak.scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/breaks-streak.png' });
  await section.scrollIntoViewIfNeeded();
  await section.getByRole('button', { name: '+ Tilføj pause' }).click();
  await page.screenshot({ path: 'test-results/breaks-profile.png' });
  await section.getByRole('button', { name: 'Annuller' }).click();

  // Slet pausen (to tryk) – stimen falder igen
  await row.getByRole('button', { name: /^Slet pause/ }).click();
  await row.getByRole('button', { name: 'Tryk igen for at slette' }).click();
  await expect(section.getByRole('listitem')).toHaveCount(0);
  await expect(streak).toContainText('2 uger i træk');
  await expect(streak).not.toContainText('pauseuge');
});

test('stimekortet viser "Pauseuge" når denne uge er en pause (#431)', async ({ page }) => {
  await page.getByRole('navigation').getByRole('button', { name: /Profil/ }).click();
  const section = page.getByRole('region', { name: 'Pauser' });
  await section.getByRole('button', { name: '+ Tilføj pause' }).click();
  await section.getByRole('button', { name: 'Gem pause' }).click();
  // Standard: i dag → 7 dage frem. Er det sidst på ugen, dækker pausen ikke 4 af ugens dage.
  const dow = await page.evaluate(() => (new Date().getDay() + 6) % 7);
  const streak = page.getByRole('region', { name: 'Stime' });
  if (dow <= 3) await expect(streak).toContainText('Pauseuge 🏖️');
  else await expect(streak).toContainText('0 af 2 træninger denne uge');
  await expect(section.getByRole('listitem')).toContainText('🏖️ Ferie ·');
});

test('pausedage vises i månedskalenderen og i "Året", og en dag med træning åbner stadig træningen (#432)', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.getByRole('button', { name: 'Start Push' }).click();
  const bench = page.getByRole('article', { name: 'Bænkpres', exact: true });
  await bench.getByLabel('Vægt sæt 1').fill('60');
  await bench.getByLabel('Reps sæt 1').fill('5');
  await bench.getByRole('button', { name: 'Udført sæt 1' }).click();
  await page.getByRole('button', { name: 'Afslut' }).click();
  await page.getByRole('button', { name: 'Bekræft' }).click();
  await page.getByRole('button', { name: 'Luk', exact: true }).click();

  // Pause hele denne måned – også i dag, hvor der er en træning
  const r = await page.evaluate(() => {
    const now = new Date();
    const iso = (x: Date) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
    const first = new Date(now.getFullYear(), now.getMonth(), 1);
    const last = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    const other = new Date(now.getFullYear(), now.getMonth(), now.getDate() === 1 ? 2 : 1);
    return {
      from: iso(first),
      to: iso(last),
      day: new Intl.DateTimeFormat('da-DK', { day: 'numeric', month: 'long' }).format(other),
    };
  });
  await page.getByRole('navigation').getByRole('button', { name: /Profil/ }).click();
  const section = page.getByRole('region', { name: 'Pauser' });
  await section.getByRole('button', { name: '+ Tilføj pause' }).click();
  await section.getByLabel('Fra').fill(r.from);
  await section.getByLabel('Til').fill(r.to);
  await section.getByRole('button', { name: 'Gem pause' }).click();

  // "Året": pausedage har pausen i deres label
  const year = page.getByRole('region', { name: 'Året' });
  await expect(year.getByRole('img', { name: `${r.day}: Ferie`, exact: true })).toHaveCount(1);
  await expect(year.getByRole('button', { name: /sæt \(Ferie\)/ })).toHaveCount(1);

  await page.getByRole('navigation').getByRole('button', { name: /Historik/ }).click();
  const cal = page.getByRole('region', { name: /^Kalender / });
  const breakDay = cal.getByRole('button', { name: `${r.day}: Ferie`, exact: true });
  await breakDay.click();
  await expect(cal.getByRole('status')).toContainText(/🏖️ Ferie 1\.–\d+\. [a-zæø]{3}/);
  await cal.scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/breaks-calendar-dark.png' });

  await cal.getByRole('button', { name: /: Push \(Ferie\)$/ }).click();
  await expect(page.getByRole('dialog', { name: 'Push' })).toBeVisible();
  await page.getByRole('button', { name: 'Luk' }).click();

  await page.getByRole('navigation').getByRole('button', { name: /Profil/ }).click();
  await page.getByRole('group', { name: 'Tema' }).getByRole('button', { name: 'Lys' }).click();
  await page.getByRole('navigation').getByRole('button', { name: /Historik/ }).click();
  await cal.getByRole('button', { name: `${r.day}: Ferie`, exact: true }).click();
  await cal.scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/breaks-calendar-light.png' });
  await page.getByRole('navigation').getByRole('button', { name: /Profil/ }).click();
  await page.getByRole('region', { name: 'Året' }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/breaks-year-light.png' });
});
