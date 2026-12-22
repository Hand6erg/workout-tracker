import { expect, test, type Page } from '@playwright/test';
import { editState, seedState } from './seed';

async function startBench(page: Page) {
  await page.getByRole('navigation').getByRole('button', { name: /Træning/ }).click();
  await page.getByRole('button', { name: 'Start tom træning' }).click();
  const workout = page.getByRole('region', { name: 'Aktiv træning' });
  await workout.getByRole('button', { name: '+ Tilføj øvelser' }).click();
  const picker = page.getByRole('dialog', { name: 'Tilføj øvelser' });
  await picker.getByPlaceholder('Søg efter øvelse').fill('bænk');
  await picker.getByRole('button', { name: /^Bænkpres (Bryst|Ryg|Ben|Skuldre|Arme|Mave)/ }).click();
  await picker.getByRole('button', { name: 'Tilføj (1)' }).click();
  return workout.getByRole('article', { name: 'Bænkpres' });
}

async function pickScale(page: Page, name: RegExp) {
  const minimize = page.getByRole('button', { name: 'Minimér' });
  if (await minimize.isVisible()) await minimize.click();
  await page.getByRole('navigation').getByRole('button', { name: /Profil/ }).click();
  const group = page.getByRole('group', { name: 'Hvor hårdt var sættet?' });
  await group.getByRole('button', { name }).click();
  await expect(group.getByRole('button', { name })).toHaveAttribute('aria-pressed', 'true');
}

async function openWorkout(page: Page) {
  await page.getByRole('navigation').getByRole('button', { name: /Træning/ }).click();
  await page.getByRole('button', { name: /^Fortsæt:/ }).click();
  return page.getByRole('region', { name: 'Aktiv træning' }).getByRole('article', { name: 'Bænkpres' });
}

const savedRpe = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('loeft-state-v1') ?? '{}').active?.exercises?.[0]?.sets?.[0]?.rpe ?? '');

test('RIR i Profil: "RIR sæt 1" gemmes som RPE, og skift tilbage viser 8 (#678)', async ({ page }) => {
  await seedState(page, null);
  await page.goto('./');

  await pickScale(page, /^RIR/);
  await expect(page.getByText('Hvor mange reps havde du tilbage? 0 = intet tilbage.')).toBeVisible();
  await page.screenshot({ path: 'test-results/rir-profile.png' });

  let bench = await startBench(page);
  await expect(bench.getByRole('columnheader', { name: 'RIR' })).toBeVisible();
  await bench.getByLabel('Vægt sæt 1').fill('80');
  await bench.getByLabel('Reps sæt 1').fill('8');
  await bench.getByLabel('RIR sæt 1').fill('2');
  await bench.getByRole('button', { name: 'Udført sæt 1' }).click();
  await expect.poll(() => savedRpe(page)).toBe('8');
  await page.screenshot({ path: 'test-results/rir-workout.png' });

  await pickScale(page, /^RPE/);
  bench = await openWorkout(page);
  await expect(bench.getByRole('columnheader', { name: 'RPE' })).toBeVisible();
  await expect(bench.getByLabel('RPE sæt 1')).toHaveValue('8');

  // Og tilbage igen: RIR 2, også efter genindlæsning
  await pickScale(page, /^RIR/);
  await page.reload();
  // Den igangværende træning åbnes igen efter genindlæsning
  bench = page.getByRole('region', { name: 'Aktiv træning' }).getByRole('article', { name: 'Bænkpres' });
  await expect(bench.getByLabel('RIR sæt 1')).toHaveValue('2');
});

test('RIR 7 viser "RIR 0–4" og gemmes ikke (#678)', async ({ page }) => {
  await seedState(page, null);
  await page.goto('./');
  await pickScale(page, /^RIR/);
  const bench = await startBench(page);

  await bench.getByLabel('RIR sæt 1').fill('7');
  await bench.getByLabel('Reps sæt 1').click();
  await expect(bench.getByRole('alert')).toHaveText('RIR 0–4');
  await expect(bench.getByLabel('RIR sæt 1')).toHaveAttribute('aria-invalid', 'true');
  await page.screenshot({ path: 'test-results/rir-invalid.png' });
  expect(await savedRpe(page)).toBe('');

  await bench.getByLabel('RIR sæt 1').fill('4+');
  await bench.getByLabel('Reps sæt 1').click();
  await expect(bench.getByRole('alert')).toHaveCount(0);
  await expect.poll(() => savedRpe(page)).toBe('6');
});

test('RIR i Historik og på øvelsessiden: "RIR 1" ↔ "RPE 9" (#679)', async ({ page }) => {
  await seedState(page, null);
  await page.goto('./');
  await editState(page, (state) => {
    const at = Date.now() - 86_400_000;
    state.effortScale = 'rir';
    state.history = [
      { id: 'w1', name: 'Pres', startedAt: at, finishedAt: at + 3_600_000, exercises: [{ id: 'e1', exerciseId: 'bench', sets: [{ id: 's1', weight: '80', reps: '8', rpe: '9', done: true }] }] },
    ];
  });

  const checkEverywhere = async (text: string, shot?: string) => {
    await page.getByRole('navigation').getByRole('button', { name: /Historik/ }).click();
    await page.getByRole('button', { name: /^Træning / }).first().click();
    const detail = page.getByRole('dialog');
    await expect(detail.getByRole('listitem').first()).toContainText(`@ ${text}`);
    if (shot) {
      await page.waitForTimeout(400);
      await page.screenshot({ path: `test-results/${shot}` });
    }
    await detail.getByRole('button', { name: 'Luk', exact: true }).click();

    await page.getByRole('navigation').getByRole('button', { name: /Øvelser/ }).click();
    await page.getByRole('button', { name: /^Bænkpres/ }).first().click();
    const exercise = page.getByRole('dialog', { name: 'Bænkpres' });
    await expect(exercise).toContainText(`80 kg × 8 @ ${text}`);
    await exercise.getByRole('button', { name: 'Luk', exact: true }).click();
  };

  await checkEverywhere('RIR 1', 'rir-history.png');
  await pickScale(page, /^RPE/);
  await checkEverywhere('RPE 9');
});
