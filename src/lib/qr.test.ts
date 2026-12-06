import { describe, expect, it } from 'vitest';
import { encodeQr, qrByteCapacity, QR_SHARE_MAX_VERSION, qrSvgPath } from './logic';

const toRows = (m: boolean[][]) => m.map((r) => r.map((d) => (d ? '#' : '.')).join(''));

/** Read the 15 format bits around the top-left finder (same order as the standard) */
function formatBits(m: boolean[][]): number {
  const cells: [number, number][] = [];
  for (let i = 0; i <= 5; i++) cells.push([8, i]);
  cells.push([8, 7], [8, 8], [7, 8]);
  for (let i = 9; i < 15; i++) cells.push([14 - i, 8]);
  return cells.reduce((acc, [x, y], i) => acc | ((m[y][x] ? 1 : 0) << i), 0);
}

describe('QR code generator (#800)', () => {
  it('matches a reference matrix for a short text (version 1-M, mask 2)', () => {
    // Reference made with an independent QR library (segno) for "Løft" as UTF-8, level M, version 1, mask 2
    const reference = [
      '#######.......#######',
      '#.....#..#....#.....#',
      '#.###.#.###...#.###.#',
      '#.###.#.####..#.###.#',
      '#.###.#.##..#.#.###.#',
      '#.....#.#.##..#.....#',
      '#######.#.#.#.#######',
      '........###..........',
      '#.#####....#..#####..',
      '#.##.#..#.#####...#..',
      '..#.#####...#.##.#.##',
      '..#....##..####......',
      '#.##.##.##..#..#.#.##',
      '........###.#..#.....',
      '#######...##.#..#.##.',
      '#.....#.###....#####.',
      '#.###.#.#..#.#..#..#.',
      '#.###.#.##.#####.##..',
      '#.###.#.#.#.#.##.....',
      '#.....#...######.##..',
      '#######.#.#.#....#.#.',
    ];
    const qr = encodeQr('Løft', { mask: 2 })!;
    expect(qr.version).toBe(1);
    expect(qr.size).toBe(21);
    expect(toRows(qr.modules)).toEqual(reference);
  });

  it('writes correct format bits for level M and the chosen mask', () => {
    // Level M = 00, mask 2 = 010 → 00010 + BCH, masked with 0x5412 = 0x5E7C
    expect(formatBits(encodeQr('Løft', { mask: 2 })!.modules)).toBe(0x5e7c);
    // Automatic mask: the format bits always describe the mask that was used
    const auto = encodeQr('https://example.com/#del=abc')!;
    const data = (formatBits(auto.modules) ^ 0x5412) >>> 10;
    expect(data).toBe(auto.mask); // level M (00) in the top bits
  });

  it('writes the version bits from version 7', () => {
    const qr = encodeQr('a'.repeat(qrByteCapacity(6) + 1))!;
    expect(qr.version).toBe(7);
    // Version 7 information is 0x07C94, written in a 6×3 block above the bottom-left finder
    let bits = 0;
    for (let i = 0; i < 18; i++) if (qr.modules[qr.size - 11 + (i % 3)][Math.floor(i / 3)]) bits |= 1 << i;
    expect(bits).toBe(0x07c94);
  });

  it('grows with the text length', () => {
    const sizes = [10, 100, 400, 1000].map((n) => encodeQr('x'.repeat(n))!.size);
    expect(sizes).toEqual([...sizes].sort((a, b) => a - b));
    expect(new Set(sizes).size).toBe(4);
    expect(sizes[0]).toBe(21);
  });

  it('gives null when the text is longer than the supported maximum', () => {
    expect(encodeQr('x'.repeat(2331))?.version).toBe(40);
    expect(encodeQr('x'.repeat(2332))).toBeNull();
    const shareMax = qrByteCapacity(QR_SHARE_MAX_VERSION);
    expect(encodeQr('x'.repeat(shareMax), { maxVersion: QR_SHARE_MAX_VERSION })?.version).toBe(QR_SHARE_MAX_VERSION);
    expect(encodeQr('x'.repeat(shareMax + 1), { maxVersion: QR_SHARE_MAX_VERSION })).toBeNull();
  });

  it('draws one square per dark module, shifted by the quiet zone', () => {
    const qr = encodeQr('Løft', { mask: 2 })!;
    const dark = qr.modules.flat().filter(Boolean).length;
    const path = qrSvgPath(qr, 4);
    expect(path.match(/M/g)).toHaveLength(dark);
    expect(path.startsWith('M4 4h1v1h-1z')).toBe(true);
  });
});
