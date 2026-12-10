import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('./');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
});

const pad = (n: number) => String(n).padStart(2, '0');
const dayFmt = new Intl.DateTimeFormat('da-DK', { day: 'numeric', month: 'long' });

test('"+ Tilføj tidligere træning" adds a past workout from a template on a chosen date (#638)', async ({ page }) => {
  await page.getByRole('navigation').getByRole('button', { name: /Historik/ }).click();
  await page.getByRole('button', { name: '+ Tilføj tidligere træning' }).click();
  const sheet = page.getByRole('dialog', { name: 'Tilføj tidligere træning' });
  await expect(sheet.getByRole('button', { name: 'Tom træning' })).toBeVisible();
  await page.setViewportSize({ width: 360, height: 800 });
  await page.screenshot({ path: 'test-results/past-workout-sheet.png' });
  await sheet.getByRole('button', { name: 'Push', exact: true }).click();

  const editor = page.getByRole('region', { name: 'Tidligere træning' });
  await expect(editor).toBeVisible();
  // Defaults: yesterday, the current hour, 60 minutes
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  await expect(editor.getByLabel('Dato')).toHaveValue(ymd(yesterday));
  await expect(editor.getByLabel('Varighed (min)')).toHaveValue('60');
  await expect(editor.getByRole('button', { name: 'Gem' })).toBeDisabled();
  await expect(editor.getByText('Udfyld mindst ét sæt for at gemme træningen.')).toBeVisible();

  // Move it to three days ago, but stay in this month so the calendar shows it
  const day = new Date();
  day.setDate(day.getDate() > 3 ? day.getDate() - 3 : day.getDate() - 1);
  day.setHours(10, 0, 0, 0);
  await editor.getByLabel('Dato').fill(ymd(day));
  await editor.getByLabel('Starttid').fill('10:00');
  const bench = editor.getByRole('article', { name: 'Bænkpres', exact: true });
  await bench.getByLabel('Vægt sæt 1').fill('80');
  await bench.getByLabel('Reps sæt 1').fill('8');
  await page.screenshot({ path: 'test-results/past-workout-editor.png' });
  await editor.getByRole('button', { name: 'Gem' }).click();
  await expect(editor).toHaveCount(0);

  const months = ['jan', 'feb', 'mar', 'apr', 'maj', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];
  await expect(page.getByRole('status').filter({ hasText: `Træning tilføjet ${day.getDate()}. ${months[day.getMonth()]}` })).toBeVisible();
  await page.screenshot({ path: 'test-results/past-workout-added.png' });
  const card = page.getByRole('button', { name: 'Træning Push' });
  await expect(card).toHaveCount(1);
  await expect(card).toContainText('1 × Bænkpres');
  await expect(page.getByRole('button', { name: `${dayFmt.format(day)}: Push` })).toBeVisible();

  // Survives a reload
  await page.reload();
  await page.getByRole('navigation').getByRole('button', { name: /Historik/ }).click();
  await expect(page.getByRole('button', { name: 'Træning Push' })).toHaveCount(1);
});

test('"Annullér" on a past workout adds nothing (#638)', async ({ page }) => {
  await page.getByRole('navigation').getByRole('button', { name: /Historik/ }).click();
  await page.getByRole('button', { name: '+ Tilføj tidligere træning' }).click();
  await page.getByRole('dialog', { name: 'Tilføj tidligere træning' }).getByRole('button', { name: 'Tom træning' }).click();
  const editor = page.getByRole('region', { name: 'Tidligere træning' });
  await editor.getByRole('button', { name: '+ Tilføj øvelser' }).click();
  const picker = page.getByRole('dialog', { name: 'Tilføj øvelser' });
  await picker.getByPlaceholder('Søg efter øvelse').fill('bænkpres');
  await picker.getByRole('button', { name: /^Bænkpres/ }).first().click();
  await picker.getByRole('button', { name: 'Tilføj (1)' }).click();
  await editor.getByLabel('Vægt sæt 1').fill('60');
  await editor.getByLabel('Reps sæt 1').fill('10');
  await editor.getByRole('button', { name: 'Annullér' }).click();
  await expect(editor).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Træning / })).toHaveCount(0);
  await expect(page.getByText(/Træning tilføjet/)).toHaveCount(0);
});

test.describe('past workout from an empty calendar day (#639)', () => {
  test.beforeEach(async ({ page }) => {
    await page.clock.install({ time: new Date('2026-12-20T15:30:00') });
    await page.setViewportSize({ width: 360, height: 800 });
    // One finished workout on 2 Dec so the calendar shows, and a holiday on 10–12 Dec.
    // Built from the app's own saved state and written before the app starts on the next load.
    await page.goto('./');
    await expect.poll(() => page.evaluate(() => localStorage.getItem('loeft-state-v1') !== null)).toBe(true);
    await page.evaluate(() => {
      const s = JSON.parse(localStorage.getItem('loeft-state-v1')!);
      const at = new Date(2026, 11, 2, 9, 0).getTime();
      s.history = [
        { id: 'w1', name: 'Pull', startedAt: at, finishedAt: at + 3_600_000, exercises: [{ id: 'e1', exerciseId: 'bench', sets: [{ id: 's1', weight: '70', reps: '5', rpe: '', done: true }] }] },
      ];
      s.breaks = [{ id: 'b1', kind: 'ferie', from: new Date(2026, 11, 10).getTime(), to: new Date(2026, 11, 12).getTime() }];
      sessionStorage.setItem('seed-639', JSON.stringify(s));
    });
    await page.addInitScript(() => {
      const seed = sessionStorage.getItem('seed-639');
      if (!seed) return;
      sessionStorage.removeItem('seed-639');
      localStorage.setItem('loeft-state-v1', seed);
    });
    await page.reload();
    await page.getByRole('navigation').getByRole('button', { name: /Historik/ }).click();
  });

  test('tap an empty day → "+ Tilføj træning denne dag" → the day is marked and opens the workout', async ({ page }) => {
    const cal = page.getByRole('region', { name: /^Kalender / });
    const addBtn = cal.getByRole('button', { name: '+ Tilføj træning denne dag' });
    await expect(addBtn).toHaveCount(0);
    // Today and future days can't be tapped
    await expect(cal.getByRole('button', { name: /^20\. december/ })).toHaveCount(0);
    await expect(cal.getByRole('button', { name: /^21\. december/ })).toHaveCount(0);

    const day = cal.getByRole('button', { name: '15. december: ingen træning' });
    await day.click();
    await expect(day).toHaveAttribute('aria-pressed', 'true');
    await expect(addBtn).toBeVisible();
    // The calendar still fits the phone width with all the tappable days
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    await cal.scrollIntoViewIfNeeded();
    await page.screenshot({ path: 'test-results/past-workout-calendar-day.png' });
    // Tapping again hides it
    await day.click();
    await expect(addBtn).toHaveCount(0);
    await day.click();
    await addBtn.click();

    await page.getByRole('dialog', { name: 'Tilføj tidligere træning' }).getByRole('button', { name: 'Push', exact: true }).click();
    const editor = page.getByRole('region', { name: 'Tidligere træning' });
    await expect(editor.getByLabel('Dato')).toHaveValue('2026-12-15');
    await expect(editor.getByLabel('Starttid')).toHaveValue('15:00');
    const bench = editor.getByRole('article', { name: 'Bænkpres', exact: true });
    await bench.getByLabel('Vægt sæt 1').fill('80');
    await bench.getByLabel('Reps sæt 1').fill('8');
    await editor.getByRole('button', { name: 'Gem' }).click();
    await expect(editor).toHaveCount(0);

    await expect(page.getByRole('status').filter({ hasText: 'Træning tilføjet 15. dec' })).toBeVisible();
    await cal.getByRole('button', { name: '15. december: Push' }).click();
    await expect(page.getByRole('dialog', { name: 'Push' })).toBeVisible();
  });

  test('a break day still shows its break line, plus the add button', async ({ page }) => {
    const cal = page.getByRole('region', { name: /^Kalender / });
    await cal.getByRole('button', { name: '11. december: Ferie', exact: true }).click();
    await expect(cal.getByRole('status')).toContainText('Ferie');
    await expect(cal.getByRole('button', { name: '+ Tilføj træning denne dag' })).toBeVisible();
    await cal.scrollIntoViewIfNeeded();
    await page.screenshot({ path: 'test-results/past-workout-calendar-break.png' });
    // Choosing another empty day hides the break line
    await cal.getByRole('button', { name: '14. december: ingen træning' }).click();
    await expect(cal.getByRole('status')).toHaveCount(0);
    await expect(cal.getByRole('button', { name: '+ Tilføj træning denne dag' })).toBeVisible();
  });
});
