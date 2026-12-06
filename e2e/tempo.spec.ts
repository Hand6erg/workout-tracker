import { expect, test, type Page } from '@playwright/test';

/** Optager bip, så testen kan se metronomen bippe ved faseskift. */
async function stubBeeps(page: Page) {
  await page.addInitScript(() => {
    const log: string[] = [];
    (window as unknown as { __beeps: string[] }).__beeps = log;
    Object.defineProperty(navigator, 'vibrate', { configurable: true, value: () => true });
    const param = { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {} };
    class FakeAudio {
      state = 'running';
      currentTime = 0;
      destination = {};
      resume() {
        return Promise.resolve();
      }
      createOscillator() {
        return { type: '', frequency: param, connect() {}, start: () => log.push('beep'), stop() {} };
      }
      createGain() {
        return { gain: param, connect() {} };
      }
    }
    (window as unknown as { AudioContext: unknown }).AudioContext = FakeAudio;
  });
}

const beeps = (page: Page) => page.evaluate(() => (window as unknown as { __beeps: string[] }).__beeps.length);

test.beforeEach(async ({ page }) => {
  await stubBeeps(page);
  await page.clock.install();
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
});

test('sæt tempo 3-1-1-0 på Bænkpres, ugyldigt tempo afvises (#562)', async ({ page }) => {
  await page.getByRole('button', { name: 'Start Push' }).click();
  const workout = page.getByRole('region', { name: 'Aktiv træning' });
  const bench = workout.getByRole('article', { name: 'Bænkpres', exact: true });

  await bench.getByRole('button', { name: 'Tempo for Bænkpres', exact: true }).click();
  const sheet = page.getByRole('dialog', { name: 'Tempo: Bænkpres' });
  await sheet.getByLabel('Tempo').fill('hurtigt');
  await sheet.getByRole('button', { name: 'Gem' }).click();
  await expect(sheet.getByRole('alert')).toContainText('Ugyldigt tempo');
  await expect(sheet).toBeVisible();
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'test-results/tempo-sheet.png' });

  await sheet.getByLabel('Tempo').fill('3110');
  await sheet.getByRole('button', { name: 'Gem' }).click();
  await expect(sheet).toHaveCount(0);
  await expect(bench.getByRole('button', { name: 'Tempo for Bænkpres: 3-1-1-0' })).toHaveText('Tempo 3-1-1-0');
  await expect(bench.getByRole('button', { name: '▶ Tempo' })).toBeVisible();
  await page.screenshot({ path: 'test-results/tempo-card.png' });

  // Tempoet overlever en genindlæsning, og "Intet tempo" fjerner det igen
  await page.reload();
  await expect(bench.getByRole('button', { name: 'Tempo for Bænkpres: 3-1-1-0' })).toBeVisible();
  await bench.getByRole('button', { name: 'Tempo for Bænkpres: 3-1-1-0' }).click();
  await sheet.getByRole('button', { name: 'Intet tempo' }).click();
  await expect(bench.getByRole('button', { name: 'Tempo for Bænkpres', exact: true })).toHaveText('+ tempo');
  await expect(bench.getByRole('button', { name: '▶ Tempo' })).toHaveCount(0);
});

test('metronomen tæller faser og reps og udfylder reps i sæt 1 (#562)', async ({ page }) => {
  await page.getByRole('button', { name: 'Start Push' }).click();
  const workout = page.getByRole('region', { name: 'Aktiv træning' });
  const bench = workout.getByRole('article', { name: 'Bænkpres', exact: true });
  await bench.getByRole('button', { name: 'Tempo for Bænkpres', exact: true }).click();
  await page.getByRole('dialog', { name: 'Tempo: Bænkpres' }).getByLabel('Tempo').fill('3-1-1-0');
  await page.getByRole('dialog', { name: 'Tempo: Bænkpres' }).getByRole('button', { name: 'Gem' }).click();

  await bench.getByRole('button', { name: '▶ Tempo' }).click();
  const sheet = page.getByRole('dialog', { name: 'Tempo 3-1-1-0: Bænkpres' });
  const metronome = sheet.getByRole('timer', { name: 'Metronom' });
  await expect(metronome).toContainText('Ned 3');
  await expect(metronome).toContainText('Rep 1');
  const start = await beeps(page);
  expect(start).toBeGreaterThanOrEqual(1);
  await expect(sheet.getByRole('button', { name: /^Udfyld/ })).toHaveCount(0);

  await page.clock.runFor(3_200);
  await expect(metronome).toContainText('Bund 1');
  await page.clock.runFor(1_000);
  await expect(metronome).toContainText('Op 1');
  expect(await beeps(page)).toBe(start + 2);
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'test-results/tempo-metronome.png' });

  // 5 reps à 5 sek.
  await page.clock.runFor(21_000);
  await expect(metronome).toContainText('Rep 6');
  await sheet.getByRole('button', { name: 'Udfyld 5 reps' }).click();
  await expect(sheet).toHaveCount(0);
  await expect(bench.getByLabel('Reps sæt 1')).toHaveValue('5');
});

test('tempo-kortet og metronomen holder sig inden for skærmen med stor tekst (#562)', async ({ page }) => {
  await page.getByRole('navigation').getByRole('button', { name: /Profil/ }).click();
  await page.getByLabel(/Stor tekst/).check();
  await page.getByRole('navigation').getByRole('button', { name: /Træning/ }).click();
  await page.getByRole('button', { name: 'Start Push' }).click();
  const bench = page.getByRole('region', { name: 'Aktiv træning' }).getByRole('article', { name: 'Bænkpres', exact: true });
  await bench.getByRole('button', { name: 'Tempo for Bænkpres', exact: true }).click();
  await page.getByRole('dialog', { name: 'Tempo: Bænkpres' }).getByLabel('Tempo').fill('3-1-1-0');
  await page.getByRole('dialog', { name: 'Tempo: Bænkpres' }).getByRole('button', { name: 'Gem' }).click();
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'test-results/tempo-card-large.png' });
  await bench.getByRole('button', { name: '▶ Tempo' }).click();
  await expect(page.getByRole('timer', { name: 'Metronom' })).toContainText('Ned 3');
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'test-results/tempo-metronome-large.png' });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test('tempo i skabelonen Push følger med i træningen, Historik og opsummeringen (#563)', async ({ page }) => {
  const card = page.getByRole('article', { name: 'Skabelon Push' });
  await card.getByRole('button', { name: 'Rediger reps i Push' }).click();
  const sheet = page.getByRole('dialog', { name: 'Reps: Push' });
  await sheet.getByLabel('Tempo Bænkpres').fill('langsomt');
  await sheet.getByRole('button', { name: 'Gem' }).click();
  await expect(sheet.getByRole('alert')).toContainText('ugyldigt tempo');
  await sheet.getByLabel('Tempo Bænkpres').fill('3-1-1-0');
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'test-results/tempo-template.png' });
  await sheet.getByRole('button', { name: 'Gem' }).click();
  await expect(sheet).toBeHidden();

  await card.getByRole('button', { name: 'Start Push' }).click();
  const workout = page.getByRole('region', { name: 'Aktiv træning' });
  const bench = workout.getByRole('article', { name: 'Bænkpres', exact: true });
  await expect(bench.getByRole('button', { name: 'Tempo for Bænkpres: 3-1-1-0' })).toHaveText('Tempo 3-1-1-0');

  for (const n of [1, 2]) {
    await bench.getByLabel(`Vægt sæt ${n}`).fill('60');
    await bench.getByLabel(`Reps sæt ${n}`).fill('8');
    await bench.getByRole('button', { name: `Udført sæt ${n}` }).click();
  }
  await workout.getByRole('button', { name: 'Afslut' }).click();
  await workout.getByRole('button', { name: 'Bekræft' }).click();

  // 2 sæt × 8 reps × 5 sek. = 80 sek.
  const summary = page.getByRole('region', { name: 'Opsummering' });
  await expect(summary.getByRole('region', { name: 'Tid under spænding' })).toContainText('Tid under spænding: 1:20');
  await page.waitForTimeout(400);
  await summary.getByRole('region', { name: 'Tid under spænding' }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/tempo-summary.png' });
  await page.getByRole('button', { name: 'Luk', exact: true }).click();

  await page.getByRole('navigation').getByRole('button', { name: /Historik/ }).click();
  const hcard = page.getByRole('button', { name: 'Træning Push' });
  await expect(hcard).toContainText('Bænkpres @ 3-1-1-0');
  await hcard.click();
  const detail = page.getByRole('dialog');
  await expect(detail.getByRole('heading', { name: 'Bænkpres @ 3-1-1-0' })).toBeVisible();
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'test-results/tempo-history.png' });
});
