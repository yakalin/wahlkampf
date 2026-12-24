import { describe, expect, it } from 'vitest';
import {
  apportionSeats,
  assignSeatBlocks,
  normalizeShares,
  planSeatChange,
  seatAngleDeg,
  type SeatColoringParty,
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

describe('Umsetzen beim Wechsel der Sitzverteilung', () => {
  const parties = (shares: number[], ids = ['a', 'b', 'c']): SeatColoringParty[] =>
    shares.map((share, i) => ({ partyId: ids[i] ?? `p${i}`, color: '#123456', share }));

  // 20 Slots gleichmäßig von links (−120°) nach rechts (+120°) – wie das Halbrund.
  const angles = Array.from({ length: 20 }, (_, i) => -120 + (i * 240) / 19);
  const identitySlots = angles.map((_, i) => i);
  const neutral = angles.map(() => null);

  it('erste Einfärbung aus neutral: niemand bewegt sich, jede Figur übernimmt die Partei ihres Sitzes', () => {
    const shares = parties([50, 30, 20]);
    const plan = planSeatChange({
      anglesDeg: angles,
      parties: shares,
      figureParty: neutral,
      slotByFigure: identitySlots,
    });
    expect(plan.movers).toEqual([]);
    expect(plan.slotByFigure).toEqual(identitySlots);
    expect(plan.partyByFigure).toEqual(plan.requiredBySlot);
    expect(plan.requiredBySlot.filter((p) => p === 'a').length).toBe(10);
    expect(plan.requiredBySlot.filter((p) => p === 'b').length).toBe(6);
    expect(plan.requiredBySlot.filter((p) => p === 'c').length).toBe(4);
  });

  it('gleiche Verteilung: niemand wechselt den Platz', () => {
    const shares = parties([50, 30, 20]);
    const first = planSeatChange({
      anglesDeg: angles,
      parties: shares,
      figureParty: neutral,
      slotByFigure: identitySlots,
    });
    const second = planSeatChange({
      anglesDeg: angles,
      parties: shares,
      figureParty: first.partyByFigure,
      slotByFigure: first.slotByFigure,
    });
    expect(second.movers).toEqual([]);
    expect(second.slotByFigure).toEqual(identitySlots);
  });

  it('geänderte Anteile: Ziel-Slots sind eine Permutation, Zielpartei = Sitzpartei, deterministisch', () => {
    const before = planSeatChange({
      anglesDeg: angles,
      parties: parties([50, 30, 20]),
      figureParty: neutral,
      slotByFigure: identitySlots,
    });
    const input = {
      anglesDeg: angles,
      parties: parties([20, 40, 40]),
      figureParty: before.partyByFigure,
      slotByFigure: before.slotByFigure,
    };
    const afterA = planSeatChange(input);
    const afterB = planSeatChange(input);
    expect(afterA.slotByFigure).toEqual(afterB.slotByFigure);
    expect(afterA.partyByFigure).toEqual(afterB.partyByFigure);
    expect(afterA.movers).toEqual(afterB.movers);

    // Permutation aller 20 Slots
    const used = new Set(afterA.slotByFigure);
    expect(used.size).toBe(20);
    expect(afterA.slotByFigure.every((s) => s >= 0 && s < 20)).toBe(true);

    // Jede Figur sitzt am Ende bei der Partei, die der neue Sitz verlangt
    for (let i = 0; i < 20; i++) {
      expect(afterA.partyByFigure[i]).toBe(afterA.requiredBySlot[afterA.slotByFigure[i]!]);
    }
    // Gemischte Verteilung: es muss sichtbar umgesetzt werden, aber nicht alle gleichzeitig
    expect(afterA.movers.length).toBeGreaterThan(0);
    expect(afterA.movers.length).toBeLessThan(20);
    expect(afterA.movers.length + afterA.stayers.length).toBe(20);

    // Laufwege bleiben lokal: Figuren, die ihre Partei behalten, wandern nicht quer durch den Saal
    for (const i of afterA.movers) {
      if (before.partyByFigure[i] !== afterA.partyByFigure[i]) continue;
      const from = angles[before.slotByFigure[i]!]!;
      const to = angles[afterA.slotByFigure[i]!]!;
      expect(Math.abs(to - from)).toBeLessThanOrEqual(120);
    }
  });

  it('überzählige Figuren schrumpfender Parteien wechseln zu wachsenden Parteien', () => {
    const before = planSeatChange({
      anglesDeg: angles,
      parties: parties([70, 20, 10]),
      figureParty: neutral,
      slotByFigure: identitySlots,
    });
    const after = planSeatChange({
      anglesDeg: angles,
      parties: parties([10, 30, 60]),
      figureParty: before.partyByFigure,
      slotByFigure: before.slotByFigure,
    });
    const countBefore = (p: string) => before.partyByFigure.filter((x) => x === p).length;
    const countAfter = (p: string) => after.partyByFigure.filter((x) => x === p).length;
    expect(countBefore('a')).toBe(14);
    expect(countAfter('a')).toBe(2);
    expect(countAfter('c')).toBe(12);
    // Alle Figuren der geschrumpften Partei a, die nicht bleiben können, sind umgezogen
    const movedFromA = after.movers.filter((i) => before.partyByFigure[i] === 'a').length;
    expect(movedFromA).toBe(12);
    // Partei c wächst stark → ihre Sitze werden von Wechslern aufgefüllt
    expect(after.movers.some((i) => before.partyByFigure[i] !== after.partyByFigure[i])).toBe(true);
  });

  it('Wechsel nach neutral und zurück: keine Bewegung, Parteien werden übernommen/verworfen', () => {
    const before = planSeatChange({
      anglesDeg: angles,
      parties: parties([50, 50]),
      figureParty: neutral,
      slotByFigure: identitySlots,
    });
    const neutralPlan = planSeatChange({
      anglesDeg: angles,
      parties: [],
      figureParty: before.partyByFigure,
      slotByFigure: before.slotByFigure,
    });
    expect(neutralPlan.movers).toEqual([]);
    expect(neutralPlan.partyByFigure.every((p) => p === null)).toBe(true);
    expect(neutralPlan.slotByFigure).toEqual(identitySlots);

    const back = planSeatChange({
      anglesDeg: angles,
      parties: parties([30, 70]),
      figureParty: neutralPlan.partyByFigure,
      slotByFigure: neutralPlan.slotByFigure,
    });
    expect(back.movers).toEqual([]);
    expect(back.partyByFigure).toEqual(back.requiredBySlot);
  });
});
