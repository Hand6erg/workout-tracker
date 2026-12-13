import { describe, expect, it } from 'vitest';
import { initialState, installHelp, installPlatform, loadState, onlyDeviceChange, reducer, showInstallCard, syncPayload } from './logic';
import type { AppState, Workout } from './types';

const DAY = 86_400_000;
const NOW = new Date(2026, 11, 4, 12).getTime();

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const DESKTOP = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const finished = { id: 'w1', name: 'Push', startedAt: NOW - 2 * DAY, finishedAt: NOW - 2 * DAY + 3600_000, exercises: [] } as unknown as Workout;
const withHistory = (): AppState => ({ ...initialState(), history: [finished] });

describe('installPlatform (#510)', () => {
  it('finds iPhone, Android, desktop and installed', () => {
    expect(installPlatform(IPHONE, false)).toBe('ios');
    expect(installPlatform(ANDROID, false)).toBe('android');
    expect(installPlatform(DESKTOP, false)).toBe('other');
    expect(installPlatform(IPHONE, true)).toBe('installed');
    expect(installPlatform(ANDROID, true)).toBe('installed');
  });
});

describe('showInstallCard (#510)', () => {
  it('hidden when installed or on desktop, shown in a phone tab with history', () => {
    const s = withHistory();
    expect(showInstallCard(s, 'installed', NOW)).toBe(false);
    expect(showInstallCard(s, 'other', NOW)).toBe(false);
    expect(showInstallCard(s, 'ios', NOW)).toBe(true);
    expect(showInstallCard(s, 'android', NOW)).toBe(true);
  });

  it('a brand-new user sees it only after opening the app on 2 different days', () => {
    let s = reducer(initialState(), { type: 'APP_OPENED', now: NOW });
    expect(showInstallCard(s, 'android', NOW)).toBe(false);
    s = reducer(s, { type: 'APP_OPENED', now: NOW + 3600_000 });
    expect(showInstallCard(s, 'android', NOW)).toBe(false);
    s = reducer(s, { type: 'APP_OPENED', now: NOW + DAY });
    expect(showInstallCard(s, 'android', NOW + DAY)).toBe(true);
  });

  it('opening twice on the same day does not change the state', () => {
    const s = reducer(initialState(), { type: 'APP_OPENED', now: NOW });
    expect(reducer(s, { type: 'APP_OPENED', now: NOW + 60_000 })).toBe(s);
  });

  it('hidden after "Ikke nu", back after 30 days, never after the second "Ikke nu"', () => {
    let s = reducer(withHistory(), { type: 'DISMISS_INSTALL', now: NOW });
    expect(showInstallCard(s, 'ios', NOW + DAY)).toBe(false);
    expect(showInstallCard(s, 'ios', NOW + 29 * DAY)).toBe(false);
    expect(showInstallCard(s, 'ios', NOW + 30 * DAY)).toBe(true);
    s = reducer(s, { type: 'DISMISS_INSTALL', now: NOW + 30 * DAY });
    expect(showInstallCard(s, 'ios', NOW + 400 * DAY)).toBe(false);
  });
});

describe('loadState with install state (#510)', () => {
  it('old saved data without the field loads unchanged with the default', () => {
    const { installPrompt: _omit, ...old } = withHistory();
    void _omit;
    const s = loadState(JSON.stringify(old));
    expect(s.installPrompt).toEqual({ dismissedAt: null, asks: 0, openDays: [] });
    expect(s.history).toEqual(old.history);
    expect(s.templates).toEqual(old.templates);
  });

  it('saved install state survives a reload; broken values are cleaned', () => {
    const s = reducer(withHistory(), { type: 'DISMISS_INSTALL', now: NOW });
    expect(loadState(JSON.stringify(s)).installPrompt).toEqual({ dismissedAt: NOW, asks: 1, openDays: [] });
    expect(loadState(JSON.stringify({ ...s, installPrompt: { dismissedAt: 'x', asks: -3, openDays: 'y' } })).installPrompt).toEqual({
      dismissedAt: null,
      asks: 0,
      openDays: [],
    });
  });
});

describe('install state stays on this device (#511)', () => {
  it('is not sent online, and opening the app alone does not count as a change to sync', () => {
    const s = withHistory();
    expect('installPrompt' in syncPayload(s)).toBe(false);
    const opened = reducer(s, { type: 'APP_OPENED', now: NOW });
    expect(onlyDeviceChange(s, opened)).toBe(true);
    expect(onlyDeviceChange(s, reducer(s, { type: 'DISMISS_INSTALL', now: NOW }))).toBe(true);
    expect(onlyDeviceChange(s, { ...opened, weeklyGoal: 5 })).toBe(false);
  });
});

describe('installHelp (#512)', () => {
  it('iPhone gets the 2-step guide, Android and desktop the browser prompt, installed nothing', () => {
    expect(installHelp('ios')).toBe('guide');
    expect(installHelp('android')).toBe('prompt');
    expect(installHelp('other')).toBe('prompt');
    expect(installHelp('installed')).toBe('installed');
  });
});
