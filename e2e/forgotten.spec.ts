import { expect, test } from '@playwright/test';
import { seedState } from './seed';

const week = 7 * 24 * 3600 * 1000;
const workout = (now: number, k: number, exerciseId: string, weight: string) => {
  const set = (id: string) => ({ id, weight, reps: '8', rpe: '', done: true });
  return {
    id: `w${k}${exerciseId}`,
    name: 'Træning',
    startedAt: now - k * week - 2 * 3600 * 1000,
    finishedAt: now - k * week - 3600 * 1000,
    exercises: [{ id: `we${k}${exerciseId}`, exerciseId, sets: [set(`s${k}${exerciseId}a`), set(`s${k}${exerciseId}b`)] }],
  };
};

test('"Ikke trænet længe" i Øvelser: glemt Bænkpres kan droppes og hentes tilbage (#451)', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  // 3 træninger med Bænkpres for 8, 7 og 6 uger siden; Squat i sidste uge
  const now = Date.now();
  const w = (k: number, id: string) => workout(now, k, id, '80');
  await seedState(page, { version: 1, history: [w(1, 'squat'), w(1.1, 'squat'), w(1.2, 'squat'), w(6, 'bench'), w(7, 'bench'), w(8, 'bench')] });
  await page.goto('/');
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

test('"Du har ikke lavet … i 6 uger" på startskærmen: "Træn den nu" og "Skjul" (#452)', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.clock.install({ time: new Date('2026-11-20T10:00:00') });
  // 3 træninger med Pull-ups for 8, 7 og 6 uger siden
  const now = new Date('2026-11-20T10:00:00').getTime();
  await seedState(page, { version: 1, history: [6, 7, 8].map((k) => workout(now, k, 'pullup', '0')) });
  await page.goto('/');

  const card = page.getByRole('region', { name: 'Ikke trænet længe' });
  await expect(card).toContainText('Du har ikke lavet Pull-up i 6 uger');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await card.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await page.screenshot({ path: 'test-results/forgotten-nudge.png' });

  await card.getByRole('button', { name: 'Træn den nu' }).click();
  await expect(page.getByRole('heading', { name: 'Pull-up' })).toBeVisible();
  const active = await page.evaluate(() => JSON.parse(localStorage.getItem('loeft-state-v1')!).active);
  expect(active.exercises.map((e: { exerciseId: string }) => e.exerciseId)).toEqual(['pullup']);

  // Ny side uden aktiv træning: "Skjul" holder også efter genindlæsning
  // (deliberately edits the running app's saved state mid-test; nothing is pending a save here)
  await page.evaluate(() => {
    const key = 'loeft-state-v1';
    const s = JSON.parse(localStorage.getItem(key)!);
    s.active = null;
    localStorage.setItem(key, JSON.stringify(s));
  });
  await page.reload();
  await card.getByRole('button', { name: 'Skjul Pull-up i 2 uger' }).click();
  await expect(card).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Træning', exact: true })).toBeVisible();
  await expect(card).toHaveCount(0);
});
