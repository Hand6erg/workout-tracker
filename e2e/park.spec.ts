import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
});

test('"⏭ Senere" parkerer en øvelse, og "Venter"-chippen henter den tilbage (#628)', async ({ page }) => {
  await page.getByRole('button', { name: 'Start Push' }).click();
  const workout = page.getByRole('region', { name: 'Aktiv træning' });
  const cards = workout.locator('article.ex-block');
  const names = await cards.evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')));
  expect(names.length).toBeGreaterThan(2);
  const [first, second] = names as string[];

  await workout.getByRole('button', { name: `Flyt ${first} til senere` }).click();
  // Den parkerede øvelse ligger nu sidst som et lille kort
  await expect(cards.last()).toHaveAttribute('aria-label', first);
  await expect(cards.last()).toContainText('Venter på en ledig maskine');
  const chip = workout.getByRole('group', { name: 'Venter på en ledig maskine' }).getByRole('button', { name: `Hent ${first} tilbage` });
  await expect(chip).toBeVisible();
  await page.screenshot({ path: 'test-results/park-waiting.png' });
  await cards.last().scrollIntoViewIfNeeded();
  await cards.last().screenshot({ path: 'test-results/park-card.png' });

  // Kryds et sæt af i den næste øvelse, så "hvor man er" er efter den
  const next = workout.getByRole('article', { name: second, exact: true });
  await next.getByLabel('Vægt sæt 1').fill('20');
  await next.getByLabel('Reps sæt 1').fill('8');
  await next.getByRole('button', { name: 'Udført sæt 1' }).click();

  await chip.click();
  await expect(chip).toHaveCount(0);
  await expect(workout.getByRole('group', { name: 'Venter på en ledig maskine' })).toHaveCount(0);
  const after = await cards.evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')));
  expect(after.slice(0, 2)).toEqual([second, first]);
  // Øvelsen er fuld størrelse igen med sine sæt
  await expect(workout.getByRole('article', { name: first, exact: true }).getByLabel('Vægt sæt 1')).toBeVisible();
});

test('"Afslut" minder om en ventende øvelse: "Tag den nu" henter den, "Afslut alligevel" afslutter (#629)', async ({ page }) => {
  await page.getByRole('button', { name: 'Start Push' }).click();
  const workout = page.getByRole('region', { name: 'Aktiv træning' });
  const cards = workout.locator('article.ex-block');
  const [first, second] = (await cards.evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')))) as string[];

  const next = workout.getByRole('article', { name: second, exact: true });
  await next.getByLabel('Vægt sæt 1').fill('20');
  await next.getByLabel('Reps sæt 1').fill('8');
  await next.getByRole('button', { name: 'Udført sæt 1' }).click();
  await workout.getByRole('button', { name: `Flyt ${first} til senere` }).click();

  await workout.getByRole('button', { name: 'Afslut' }).click();
  const dialog = page.getByRole('dialog', { name: 'Afslut træning' });
  await expect(dialog).toContainText(`Du mangler stadig ${first}`);
  await page.waitForTimeout(400); // vent på at arket er gledet helt ind før skærmbilledet
  await page.screenshot({ path: 'test-results/park-reminder.png' });
  await dialog.getByRole('button', { name: 'Tag den nu' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(workout.getByRole('group', { name: 'Venter på en ledig maskine' })).toHaveCount(0);
  await expect(workout.getByRole('article', { name: first, exact: true }).getByLabel('Vægt sæt 1')).toBeVisible();

  await workout.getByRole('button', { name: `Flyt ${first} til senere` }).click();
  await workout.getByRole('button', { name: 'Afslut' }).click();
  await dialog.getByRole('button', { name: 'Afslut alligevel' }).click();
  await expect(page.getByRole('region', { name: 'Aktiv træning' })).toHaveCount(0);
});

test('uden ventende øvelser afsluttes som altid (#629)', async ({ page }) => {
  await page.getByRole('button', { name: 'Start Push' }).click();
  const workout = page.getByRole('region', { name: 'Aktiv træning' });
  const first = workout.locator('article.ex-block').first();
  await first.getByLabel('Vægt sæt 1').fill('20');
  await first.getByLabel('Reps sæt 1').fill('8');
  await first.getByRole('button', { name: 'Udført sæt 1' }).click();
  await workout.getByRole('button', { name: 'Afslut' }).click();
  await expect(page.getByText(/Du mangler stadig/)).toHaveCount(0);
  await workout.getByRole('button', { name: 'Bekræft' }).click();
  await expect(page.getByRole('region', { name: 'Aktiv træning' })).toHaveCount(0);
});
