import { describe, expect, it } from 'vitest';
import {
  apportionSeats,
  assignSeatBlocks,
  normalizeShares,
  seatAngleDeg,
} from './seating';

describe('Sitzverteilung (Reveal)', () => {
  it('normiert positive Anteile auf Summe 1 und ignoriert negative/ungültige', () => {
    expect(normalizeShares([30, 20, 50])).toEqual([0.3, 0.2, 0.5]);
    expect(normalizeShares([-5, 10, Number.NaN])).toEqual([0, 1, 0]);
    expect(normalizeShares([0, 0])).toEqual([0, 0]);
  });

  it('verteilt Sitze exakt proportional (Summe = Sitze, größerer Anteil ≥ kleinerer)', () => {
    const shares = [34, 22, 18, 16, 10];
    const counts = apportionSeats(shares, 708);
    expect(counts).toEqual([241, 156, 127, 113, 71]);
    expect(counts.reduce((a, b) => a + b, 0)).toBe(708);
    for (let i = 1; i < counts.length; i++) {
      expect(counts[i - 1]!).toBeGreaterThanOrEqual(counts[i]!);
    }
  });

  it('bleibt deterministisch bei Gleichstand (niedrigerer Index zuerst)', () => {
    expect(apportionSeats([1, 1, 1], 4)).toEqual([2, 1, 1]);
    expect(apportionSeats([1, 1, 1], 5)).toEqual([2, 2, 1]);
    expect(apportionSeats([1, 1, 1], 3)).toEqual([1, 1, 1]);
    expect(apportionSeats([1, 1, 1], 2)).toEqual([1, 1, 0]);
  });

  it('behandelt Sonderfälle (keine Sitze, eine Partei, mehr Parteien als Sitze)', () => {
    expect(apportionSeats([10, 20], 0)).toEqual([0, 0]);
    expect(apportionSeats([0, 0], 10)).toEqual([0, 0]);
    expect(apportionSeats([42], 10)).toEqual([10]);
    const counts = apportionSeats([1, 1, 1, 1, 1], 3);
    expect(counts).toEqual([1, 1, 1, 0, 0]);
    expect(counts.reduce((a, b) => a + b, 0)).toBe(3);
  });

  it('teilt Sitze deterministisch in zusammenhängende Blöcke entlang aufsteigendem Winkel', () => {
    // Sitze bewusst unsortiert übergeben (wie in der Halle gebaut)
    const angles = [10, -50, 80, -110, 30, -20, 55, -90];
    const shares = [50, 30, 20];
    const a = assignSeatBlocks(angles, shares);
    const b = assignSeatBlocks(angles, shares);
    expect(Array.from(a.blockBySeat)).toEqual(Array.from(b.blockBySeat));
    expect(a.counts).toEqual([4, 2, 2]); // 8 Sitze
    expect(a.counts.reduce((x, y) => x + y, 0)).toBe(8);

    // Sortierte Reihenfolge muss lückenlos Block 0..2 ergeben
    const order = angles
      .map((angle, i) => ({ angle, i }))
      .sort((x, y) => x.angle - y.angle);
    expect(order.map((o) => a.blockBySeat[o.i])).toEqual([0, 0, 0, 0, 1, 1, 2, 2]);

    // Offset innerhalb des Blocks steigt von 0 auf 1
    const block0 = order.slice(0, 4).map((o) => a.offsetInBlock[o.i]!);
    expect(block0[0]).toBe(0);
    expect(block0[3]).toBeCloseTo(1);
  });

  it('lässt Sitze neutral, wenn keine positiven Anteile übergeben werden oder die Liste leer ist', () => {
    const zero = assignSeatBlocks([-10, 0, 10], [0, 0]);
    expect(Array.from(zero.blockBySeat)).toEqual([-1, -1, -1]);
    expect(zero.counts).toEqual([0, 0]);
    const empty = assignSeatBlocks([], [50, 50]);
    expect(Array.from(empty.blockBySeat)).toEqual([]);
    expect(empty.counts.reduce((a, b) => a + b, 0)).toBe(0);
  });

  it('ordnet Winkel korrekt relativ zu +Z ein (links = negativ)', () => {
    expect(seatAngleDeg(0, 10)).toBeCloseTo(0);
    expect(seatAngleDeg(-10, 0)).toBeCloseTo(-90);
    expect(seatAngleDeg(10, 0)).toBeCloseTo(90);
  });
});
