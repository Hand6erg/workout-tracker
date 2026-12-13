import { expect, test, type Page } from '@playwright/test';
import { editState, seedState } from './seed';

/** Bench on Oct 20 (80 × 5), Nov 3 (75 × 5, lighter) and Nov 10 (85 × 5, new record); "today" is Nov 20 */
async function seed(page: Page) {
  await page.clock.setFixedTime(new Date(2026, 10, 20, 9));
  await seedState(page, null);
  await page.goto('./');
  await editState(page, (state) => {
    const w = (id: string, m: number, d: number, weight: string) => {
      const at = new Date(2026, m, d, 17).getTime();
      return { id, name: `Push ${d}`, startedAt: at, finishedAt: at + 3_600_000, exercises: [{ id: `e-${id}`, exerciseId: 'bench', sets: [{ id: `s-${id}`, weight, reps: '5', rpe: '', done: true }] }] };
    };
    state.history = [w('w3', 10, 10, '85'), w('w2', 10, 3, '75'), w('w1', 9, 20, '80')];
  });
  await page.getByRole('navigation').getByRole('button', { name: /Historik/ }).click();
}

test('a record day shows 🏆 in the History calendar and "1 rekorddag i november" (#667)', async ({ page }) => {
  await seed(page);
  const cal = page.getByRole('region', { name: /^Kalender / });
  const recDay = cal.getByRole('button', { name: /^10\. november: Push 10 – 2 rekorder$/ });
  await expect(recDay).toBeVisible();
  await expect(recDay).toContainText('🏆');
  const other = cal.getByRole('button', { name: /^3\. november: Push 3$/ });
  await expect(other).not.toContainText('🏆');
  await expect(cal).toContainText('1 rekorddag i november');

  // Oktober har ingen rekorddage (første gang er aldrig en rekord): linjen og knappen er skjult
  await cal.getByRole('button', { name: 'Forrige måned' }).click();
  await expect(cal).not.toContainText('rekorddag');
  await expect(cal.getByRole('button', { name: 'Kun rekorddage' })).toHaveCount(0);
});

test('"Kun rekorddage" dims the other days, and tapping the record day opens the workout (#667)', async ({ page }) => {
  await seed(page);
  const cal = page.getByRole('region', { name: /^Kalender / });
  const toggle = cal.getByRole('button', { name: 'Kun rekorddage' });
  const other = cal.getByRole('button', { name: /^3\. november/ });
  const recDay = cal.getByRole('button', { name: /^10\. november/ });
  await expect(other).not.toHaveClass(/\bdim\b/);
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await expect(other).toHaveClass(/\bdim\b/);
  await expect(recDay).not.toHaveClass(/\bdim\b/);
  await page.screenshot({ path: 'test-results/record-days.png' });

  await recDay.click();
  await expect(page.getByRole('dialog', { name: 'Push 10' })).toBeVisible();

  await toggle.click({ force: true }).catch(() => {});
});
