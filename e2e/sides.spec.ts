import { expect, test, type Page } from '@playwright/test';

async function startWith(page: Page, search: string, name: RegExp) {
  await page.getByRole('navigation').getByRole('button', { name: /Træning/ }).click();
  await page.getByRole('button', { name: 'Start tom træning' }).click();
  const workout = page.getByRole('region', { name: 'Aktiv træning' });
  await workout.getByRole('button', { name: '+ Tilføj øvelser' }).click();
  const picker = page.getByRole('dialog', { name: 'Tilføj øvelser' });
  await picker.getByPlaceholder('Søg efter øvelse').fill(search);
  await picker.getByRole('button', { name }).first().click();
  await picker.getByRole('button', { name: 'Tilføj (1)' }).click();
  return workout;
}

test('"Én side ad gangen" giver V/H-felter, og Historik viser 10/8 med 18 reps i volumen (#396)', async ({ page }) => {
  await page.goto('./');
  await page.evaluate(() => localStorage.clear());
  await page.reload();

  // Slå "Én side ad gangen" til for Bænkpres på øvelsessiden
  await page.getByRole('navigation').getByRole('button', { name: /Øvelser/ }).click();
  await page.getByPlaceholder(/Søg/).fill('Bænkpres');
  await page.getByRole('button', { name: /^Bænkpres/ }).first().click();
  const detail = page.getByRole('dialog', { name: 'Bænkpres' });
  const toggle = detail.getByRole('checkbox', { name: /Én side ad gangen/ });
  await expect(toggle).not.toBeChecked();
  await toggle.check();
  await detail.getByRole('button', { name: 'Luk' }).first().click();

  const workout = await startWith(page, 'bænk', /^Bænkpres/);
  const card = workout.getByRole('article', { name: 'Bænkpres', exact: true });
  await expect(card.getByLabel('Reps sæt 1', { exact: true })).toHaveCount(0);
  await card.getByLabel('Vægt sæt 1').fill('20');
  // V kopieres til H, indtil H ændres
  await card.getByLabel('Reps venstre sæt 1').fill('10');
  await expect(card.getByLabel('Reps højre sæt 1')).toHaveValue('10');
  await card.getByLabel('Reps højre sæt 1').fill('8');
  await card.getByRole('button', { name: 'Udført sæt 1' }).click();

  await page.setViewportSize({ width: 360, height: 800 });
  await card.scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/sides-fields.png' });

  await workout.getByRole('button', { name: 'Afslut' }).click();
  await workout.getByRole('button', { name: 'Bekræft' }).click();
  await page.getByRole('button', { name: 'Luk', exact: true }).click();

  await page.getByRole('navigation').getByRole('button', { name: /Historik/ }).click();
  // 20 kg × (10 + 8) = 360 kg
  await expect(page.getByText('360 kg').first()).toBeVisible();
  await page.getByRole('button', { name: /^Træning / }).first().click();
  await expect(page.getByRole('listitem').filter({ hasText: '20 kg × 10/8 (V/H)' })).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Luk' }).click();

  // Næste gang viser "Forrige" 20×10/8
  await page.getByRole('navigation').getByRole('button', { name: /Træning/ }).click();
  const w2 = await startWith(page, 'bænk', /^Bænkpres/);
  await expect(w2.getByRole('article', { name: 'Bænkpres', exact: true })).toContainText('20×10/8');
});

test('en almindelig øvelse har stadig ét reps-felt (#396)', async ({ page }) => {
  await page.goto('./');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  const workout = await startWith(page, 'squat', /^Squat/);
  const card = workout.getByRole('article', { name: 'Squat', exact: true });
  await expect(card.getByLabel('Reps sæt 1')).toBeVisible();
  await expect(card.getByLabel('Reps venstre sæt 1')).toHaveCount(0);
});

async function seedLunges(page: Page, sides: [string, string][]) {
  await page.goto('./');
  await page.evaluate((sides) => {
    localStorage.clear();
    const day = 86_400_000;
    const now = Date.now();
    const history = sides.map(([l, r], i) => ({
      id: `w${i}`,
      name: 'Ben',
      startedAt: now - (i + 1) * day,
      finishedAt: now - (i + 1) * day + 3_600_000,
      exercises: [
        {
          id: `we${i}`,
          exerciseId: 'lunge',
          sets: [{ id: `s${i}`, weight: '20', reps: String(Math.min(+l, +r)), rpe: '', done: true, repsLeft: l, repsRight: r }],
        },
      ],
    }));
    localStorage.setItem('loeft-state-v1', JSON.stringify({ version: 1, history }));
  }, sides);
  await page.reload();
}

async function openLunges(page: Page) {
  await page.getByRole('navigation').getByRole('button', { name: /Øvelser/ }).click();
  await page.getByPlaceholder(/Søg/).fill('Lunges');
  await page.getByRole('button', { name: /^Lunges/ }).first().click();
  return page.getByRole('dialog', { name: 'Lunges' });
}

test('10/8-sæt viser "Højre side … svagere" og "Start med højre side" (#397)', async ({ page }) => {
  await seedLunges(page, [['10', '8'], ['10', '8']]);
  const detail = await openLunges(page);
  const line = detail.getByRole('status', { name: 'Balance mellem siderne' });
  await expect(line).toContainText('Højre side 20 % svagere de sidste 4 uger');
  await page.setViewportSize({ width: 360, height: 800 });
  await line.scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/sides-balance.png' });
  await detail.getByRole('button', { name: 'Luk' }).first().click();

  const workout = await startWith(page, 'lunges', /^Lunges/);
  await expect(workout.getByRole('article', { name: 'Lunges', exact: true })).toContainText('Start med højre side');
});

test('lige sider viser "Begge sider lige stærke", og ingen data viser ingen linje (#397)', async ({ page }) => {
  await seedLunges(page, [['10', '10']]);
  let detail = await openLunges(page);
  await expect(detail.getByRole('status', { name: 'Balance mellem siderne' })).toContainText('Begge sider lige stærke');
  await detail.getByRole('button', { name: 'Luk' }).first().click();

  await seedLunges(page, []);
  detail = await openLunges(page);
  await expect(detail.getByRole('checkbox', { name: /Én side ad gangen/ })).toBeChecked();
  await expect(detail.getByRole('status', { name: 'Balance mellem siderne' })).toHaveCount(0);
});
