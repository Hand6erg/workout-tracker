import { describe, expect, it } from 'vitest';
import { photoCompareText, photoGapText, PHOTO_MAX_SIDE, bodyWeightOnPhotoDay, defaultComparePair, initialState, isPhotoPose, loadState, photoDays, photoFileNames, photoSize, type PhotoMeta, type PhotoPose } from './logic';
import { listPhotos } from './photos';

const DAY = 86_400_000;
const T0 = new Date('2026-11-15T10:00:00').getTime();
const photo = (id: string, at: number, pose: PhotoPose = 'front'): PhotoMeta => ({ id, date: at, pose });

describe('fremskridtsfotos – logik (#495)', () => {
  it('photoDays grupperer pr. dag, nyeste først, og holder forfra/siden/bagfra adskilt', () => {
    const days = photoDays([
      photo('a', T0, 'back'),
      photo('b', T0 + 60_000, 'front'),
      photo('c', T0 + 2 * DAY, 'side'),
      photo('d', T0 + 30_000, 'side'),
      photo('e', T0 - 5 * DAY),
    ]);
    expect(days.map((d) => d.photos.map((p) => p.id))).toEqual([['c'], ['b', 'd', 'a'], ['e']]);
    expect(days.map((d) => d.photos.map((p) => p.pose))[1]).toEqual(['front', 'side', 'back']);
    expect(new Date(days[1].day).getHours()).toBe(0);
    expect(photoDays([])).toEqual([]);
  });

  it('defaultComparePair: ældste og nyeste dag for stillingen; færre end to dage → intet par', () => {
    const photos = [photo('old', T0 - 30 * DAY), photo('mid', T0 - 10 * DAY), photo('new', T0), photo('side', T0 - 60 * DAY, 'side')];
    expect(defaultComparePair(photos, 'front')).toEqual({ before: photos[0], after: photos[2] });
    expect(defaultComparePair(photos, 'side')).toBeNull();
    expect(defaultComparePair(photos, 'back')).toBeNull();
    // To fotos samme dag er stadig kun én dag
    expect(defaultComparePair([photo('a', T0), photo('b', T0 + 60_000)], 'front')).toBeNull();
  });

  it('bodyWeightOnPhotoDay: nærmeste vægt inden for ±7 dage, ellers ingen', () => {
    const state = {
      bodyLog: [
        { id: '1', date: T0 - 6 * DAY, weight: 82 },
        { id: '2', date: T0 + 2 * DAY, weight: 80.5 },
        { id: '3', date: T0 + DAY, waist: 90 },
        { id: '4', date: T0 - 20 * DAY, weight: 85 },
      ],
    };
    expect(bodyWeightOnPhotoDay(state, T0)).toBe(80.5);
    expect(bodyWeightOnPhotoDay(state, T0 - 13 * DAY)).toBe(82);
    expect(bodyWeightOnPhotoDay(state, T0 + 10 * DAY)).toBeUndefined();
    expect(bodyWeightOnPhotoDay(state, T0 - 40 * DAY)).toBeUndefined();
    expect(bodyWeightOnPhotoDay({ bodyLog: [] }, T0)).toBeUndefined();
  });

  it('photoSize beholder forholdet og forstørrer aldrig', () => {
    expect(photoSize(4000, 3000)).toEqual({ width: PHOTO_MAX_SIDE, height: 1200 });
    expect(photoSize(3024, 4032)).toEqual({ width: 1200, height: PHOTO_MAX_SIDE });
    expect(photoSize(800, 600)).toEqual({ width: 800, height: 600 });
    expect(photoSize(1600, 1600)).toEqual({ width: 1600, height: 1600 });
    expect(photoSize(0, 100)).toEqual({ width: 0, height: 0 });
  });

  it('isPhotoPose kender kun forfra, fra siden og bagfra', () => {
    expect(['front', 'side', 'back', 'top', 1].map(isPhotoPose)).toEqual([true, true, true, false, false]);
  });

  it('fotos er ikke en del af den gemte tilstand', () => {
    const s = initialState();
    expect(Object.keys(s).some((k) => /photo/i.test(k))).toBe(false);
    expect(loadState(JSON.stringify(s))).toEqual(loadState(JSON.stringify(s)));
  });

  it('uden IndexedDB giver listPhotos en tom liste i stedet for en fejl', async () => {
    expect(await listPhotos()).toEqual([]);
  });
});

describe('fremskridtsfotos – sammenlign (#497)', () => {
  const fmt = (d: number) => `${d > 0 ? '+' : d < 0 ? '−' : '±'}${String(Math.abs(Math.round(d * 10) / 10)).replace('.', ',')} kg`;
  it('photoGapText: dage under 2 uger, ellers uger; samme dag', () => {
    expect(photoGapText(T0, T0 + 3600_000)).toBe('samme dag');
    expect(photoGapText(T0, T0 + DAY)).toBe('1 dag');
    expect(photoGapText(T0 + 5 * DAY, T0)).toBe('5 dage');
    expect(photoGapText(T0, T0 + 13 * DAY)).toBe('13 dage');
    expect(photoGapText(T0, T0 + 84 * DAY)).toBe('12 uger');
  });
  it('photoCompareText: vægtforskel og tid, eller kun tid uden vægt', () => {
    expect(photoCompareText({ date: T0, kg: 85 }, { date: T0 + 84 * DAY, kg: 81.8 }, fmt)).toBe('−3,2 kg på 12 uger');
    expect(photoCompareText({ date: T0, kg: 80 }, { date: T0 + 21 * DAY, kg: 81 }, fmt)).toBe('+1 kg på 3 uger');
    expect(photoCompareText({ date: T0 }, { date: T0 + 84 * DAY, kg: 81 }, fmt)).toBe('12 uger imellem');
  });
});

describe('fremskridtsfotos – eksport (#498)', () => {
  it('photoFileNames: dato og stilling i navnet, nummer ved samme dag og stilling', () => {
    const t = new Date('2026-11-27T12:00:00').getTime();
    const photos = [photo('a', t + 60_000), photo('b', t, 'side'), photo('c', t), photo('d', t - 9 * DAY, 'back')];
    expect(photoFileNames(photos)).toEqual([
      'loeft-2026-11-27-forfra-2.jpg',
      'loeft-2026-11-27-fra-siden.jpg',
      'loeft-2026-11-27-forfra.jpg',
      'loeft-2026-11-18-bagfra.jpg',
    ]);
    expect(photoFileNames([])).toEqual([]);
  });

  it('en almindelig JSON-backup indeholder ingen fotodata', () => {
    const json = JSON.stringify(initialState());
    expect(json).not.toMatch(/photo|blob|data:image/i);
  });
});
