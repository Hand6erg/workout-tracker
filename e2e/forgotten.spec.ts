import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
});

test('"Ikke trænet længe" i Øvelser: glemt Bænkpres kan droppes og hentes tilbage (#451)', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  // 3 træninger med Bænkpres for 8, 7 og 6 uger siden; Squat i sidste uge
  await page.evaluate(() => {
    const key = 'loeft-state-v1';
    const s = JSON.parse(localStorage.getItem(key)!);
    const week = 7 * 24 * 3600 * 1000;
    const set = (id: string) => ({ id, weight: '80', reps: '8', rpe: '', done: true });
    const workout = (k: number, exerciseId: string) => ({
      id: `w${k}${exerciseId}`,
      name: 'Træning',
      startedAt: Date.now() - k * week - 2 * 3600 * 1000,
      finishedAt: Date.now() - k * week - 3600 * 1000,
      exercises: [{ id: `we${k}${exerciseId}`, exerciseId, sets: [set(`s${k}a`), set(`s${k}b`)] }],
    });
    s.history = [workout(1, 'squat'), workout(1.1, 'squat'), workout(1.2, 'squat'), workout(6, 'bench'), workout(7, 'bench'), workout(8, 'bench')];
    localStorage.setItem(key, JSON.stringify(s));
  });
  await page.reload();
  await page.getByRole('navigation').getByRole('button', { name: /Øvelser/ }).click();
  await page.getByRole('button', { name: 'Ikke trænet længe' }).click();

  const list = page.getByRole('list', { name: 'Ikke trænet længe' });
  const rows = list.getByRole('listitem');
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText('Bænkpres');
  await expect(rows.first()).toContainText('6 uger siden · 3 gange');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await page.screenshot({ path: 'test-results/forgotten-list.png' });

  // Droppe kræver et ekstra tryk
  const drop = rows.first().getByRole('button', { name: 'Jeg har droppet den' });
  await drop.click();
  await rows.first().getByRole('button', { name: 'Tryk igen for at droppe' }).click();
  await expect(page.getByText('Ingen glemte øvelser – flot!')).toBeVisible();

  await page.getByText('Droppede øvelser (1)').click();
  await page.screenshot({ path: 'test-results/forgotten-dropped.png' });
  await page.reload();
  await page.getByRole('navigation').getByRole('button', { name: /Øvelser/ }).click();
  await page.getByRole('button', { name: 'Ikke trænet længe' }).click();
  await expect(page.getByText('Ingen glemte øvelser – flot!')).toBeVisible();
  await page.getByText('Droppede øvelser (1)').click();
  await page.getByRole('button', { name: 'Fortryd Bænkpres' }).click();
  await expect(page.getByRole('list', { name: 'Ikke trænet længe' }).getByRole('listitem')).toHaveCount(1);
  await expect(page.getByText(/Droppede øvelser/)).toHaveCount(0);
});
