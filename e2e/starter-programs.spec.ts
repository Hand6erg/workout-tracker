import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('./');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.getByRole('navigation').getByRole('button', { name: /Profil/ }).click();
});

test('"Færdige programmer" i Profil laver skabeloner og program (#424)', async ({ page }) => {
  const program = page.getByRole('region', { name: 'Program' });
  await program.getByRole('button', { name: /Færdige programmer/ }).click();
  const sheet = page.getByRole('dialog', { name: 'Færdige programmer' });
  const plan = sheet.getByRole('listitem', { name: 'Helkrop 3 dage' });
  await expect(plan).toContainText(/3 dage om ugen · ca\. \d+ min · god til begyndere/);
  await expect(plan).toContainText('A: Squat, Bænkpres');
  await plan.scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/starter-programs.png' });

  await plan.getByRole('button', { name: 'Brug programmet' }).click();
  await expect(sheet).toHaveCount(0);
  const order = program.getByRole('list', { name: 'Programmets rækkefølge' }).getByRole('listitem');
  await expect(order).toHaveText([/Helkrop 3 dage · A/, /Helkrop 3 dage · B/, /Helkrop 3 dage · C/]);

  await page.reload();
  await page.getByRole('navigation').getByRole('button', { name: /Profil/ }).click();
  await expect(page.getByRole('region', { name: 'Program' }).getByRole('listitem')).toHaveText([/· A/, /· B/, /· C/]);
  await page.getByRole('navigation').getByRole('button', { name: /Træning/ }).click();
  for (const name of ['Push', 'Pull', 'Ben', 'Helkrop 3 dage · A', 'Helkrop 3 dage · B', 'Helkrop 3 dage · C']) {
    await expect(page.getByRole('heading', { name, exact: true }).first()).toBeVisible();
  }
});

test('med et program skal "Brug programmet" bekræftes (#424)', async ({ page }) => {
  const program = page.getByRole('region', { name: 'Program' });
  await program.getByRole('button', { name: 'Tilføj Push til program' }).click();
  await program.getByRole('button', { name: /Færdige programmer/ }).click();
  const plan = page.getByRole('dialog', { name: 'Færdige programmer' }).getByRole('listitem', { name: 'Helkrop 2 dage' });
  await plan.getByRole('button', { name: 'Brug programmet' }).click();
  await expect(page.getByRole('dialog', { name: 'Færdige programmer' })).toBeVisible();
  await plan.getByRole('button', { name: 'Erstat dit program?' }).click();
  await expect(page.getByRole('dialog', { name: 'Færdige programmer' })).toHaveCount(0);
  await expect(program.getByRole('listitem')).toHaveText([/Helkrop 2 dage · A/, /Helkrop 2 dage · B/]);
});

test('nye brugere ser "Kom i gang med et færdigt program" på start-skærmen (#425)', async ({ page }) => {
  await page.getByRole('navigation').getByRole('button', { name: /Træning/ }).click();
  const card = page.getByRole('region', { name: 'Kom i gang med et færdigt program' });
  await expect(card).toContainText('Vælg en plan – vi laver skabelonerne for dig');
  await page.screenshot({ path: 'test-results/starter-card.png' });

  await card.getByRole('button', { name: 'Se programmer' }).click();
  const plan = page.getByRole('dialog', { name: 'Færdige programmer' }).getByRole('listitem', { name: 'Helkrop 2 dage' });
  await plan.getByRole('button', { name: 'Brug programmet' }).click();
  await expect(page.getByRole('dialog', { name: 'Færdige programmer' })).toHaveCount(0);
  await expect(card).toHaveCount(0);
  const next = page.getByRole('region', { name: 'Næste i programmet' });
  await expect(next.getByRole('heading', { name: 'Næste: Helkrop 2 dage · A' })).toBeVisible();
  await expect(next.getByRole('button', { name: 'Start Helkrop 2 dage · A' })).toBeVisible();
});

test('"Nej tak" skjuler kortet, også efter genindlæsning (#425)', async ({ page }) => {
  await page.getByRole('navigation').getByRole('button', { name: /Træning/ }).click();
  const card = page.getByRole('region', { name: 'Kom i gang med et færdigt program' });
  await card.getByRole('button', { name: 'Nej tak' }).click();
  await expect(card).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Træning', exact: true })).toBeVisible();
  await expect(card).toHaveCount(0);
});
