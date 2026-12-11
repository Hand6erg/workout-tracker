import { expect, test, type Page } from '@playwright/test';

/** Replaces the browser's Notification with a mock that answers `answer` and records every notification shown. */
async function mockNotification(page: Page, answer: 'granted' | 'denied' | 'unsupported') {
  await page.addInitScript((answer) => {
    const w = window as unknown as Record<string, unknown>;
    const shown: { title: string; body?: string }[] = [];
    w.__shown = shown;
    if (answer === 'unsupported') {
      delete w.Notification;
      return;
    }
    // Like a real browser, the answer is remembered across reloads
    let permission = sessionStorage.getItem('__notify-permission') ?? 'default';
    class FakeNotification {
      static get permission() {
        return permission;
      }
      static async requestPermission() {
        permission = answer;
        sessionStorage.setItem('__notify-permission', answer);
        return permission;
      }
      constructor(title: string, options?: { body?: string }) {
        shown.push({ title, body: options?.body });
      }
    }
    w.Notification = FakeNotification;
    if ('ServiceWorkerRegistration' in window) {
      ServiceWorkerRegistration.prototype.showNotification = async function (title: string, options?: NotificationOptions) {
        shown.push({ title, body: options?.body });
      };
    }
  }, answer);
}

async function openProfile(page: Page) {
  await page.goto('./');
  await page.getByRole('navigation').getByRole('button', { name: /Profil/ }).click();
}

const SWITCH = 'Besked på låseskærmen, når pausen er slut';

test('slår "Besked på låseskærmen" til, giver lov og sender en testbesked – indstillingen huskes (#884)', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await mockNotification(page, 'granted');
  await openProfile(page);
  const toggle = page.getByLabel(SWITCH);
  await expect(toggle).not.toBeChecked();
  await toggle.check();
  await expect(toggle).toBeChecked();
  await page.getByRole('button', { name: '🔔 Test besked' }).click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { __shown: unknown[] }).__shown)).toEqual([
    { title: 'Pausen er slut', body: 'Bænkpres – sæt 3' },
  ]);
  await toggle.scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/rest-notify-on.png' });

  await page.reload();
  await page.getByRole('navigation').getByRole('button', { name: /Profil/ }).click();
  await expect(page.getByLabel(SWITCH)).toBeChecked();
});

test('afvist tilladelse: kontakten forbliver slået fra med en kort forklaring (#884)', async ({ page }) => {
  await mockNotification(page, 'denied');
  await openProfile(page);
  const toggle = page.getByLabel(SWITCH);
  await toggle.click();
  await expect(toggle).not.toBeChecked();
  await expect(page.getByText(/Din browser tillader ikke beskeder – lyd og vibration bruges stadig/)).toBeVisible();
  await expect(page.getByRole('button', { name: '🔔 Test besked' })).toHaveCount(0);
});

test('uden understøttelse af beskeder er kontakten slået fra og forklaret (#884)', async ({ page }) => {
  await mockNotification(page, 'unsupported');
  await openProfile(page);
  await expect(page.getByLabel(SWITCH)).toBeDisabled();
  await expect(page.getByText(/understøtter ikke beskeder/)).toBeVisible();
});
