import { expect, test } from '@playwright/test';
import { seedState } from './seed';

const NOW = new Date('2026-12-12T10:00:00');
const workout = (id: string, name: string, start: Date, weight: string) => ({
  id,
  name,
  startedAt: start.getTime(),
  finishedAt: start.getTime() + 3600 * 1000,
  exercises: [
    { id: `${id}-e`, exerciseId: 'squat', sets: [{ id: `${id}-s`, weight, reps: '5', rpe: '', done: true }] },
  ],
});

test('"På denne dag" viser træningen fra for et år siden, åbner den og kan skjules (#673)', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.clock.install({ time: NOW });
  await seedState(page, {
    version: 1,
    history: [
      workout('recent', 'Ben B', new Date('2026-12-09T17:00:00'), '110'),
      workout('old', 'Ben A', new Date('2025-12-12T17:00:00'), '80'),
    ],
  });
  await page.goto('/');

  const card = page.getByRole('region', { name: 'På denne dag' });
  await expect(card).toContainText('For et år siden: Squat 80×5 – i dag 110×5 (+30 kg)');
  await expect(card).toContainText('Ben A');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await card.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await page.screenshot({ path: 'test-results/on-this-day.png' });

  await card.getByRole('button', { name: /Åbn Ben A/ }).click();
  const detail = page.getByRole('dialog', { name: 'Ben A' });
  await expect(detail).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(detail).toHaveCount(0);

  await card.getByRole('button', { name: 'Skjul På denne dag' }).click();
  await expect(card).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Træning', exact: true })).toBeVisible();
  await expect(page.getByRole('region', { name: 'På denne dag' })).toHaveCount(0);
});

test('"På denne dag" vises ikke uden et match (#673)', async ({ page }) => {
  await page.clock.install({ time: NOW });
  await seedState(page, { version: 1, history: [workout('old', 'Ben A', new Date('2025-12-20T17:00:00'), '80')] });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Træning', exact: true })).toBeVisible();
  await expect(page.getByRole('region', { name: 'På denne dag' })).toHaveCount(0);
});
