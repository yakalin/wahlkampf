/**
 * Sitzverteilung für den Reveal im Plenarsaal (reine, deterministische Logik).
 *
 * Die Abgeordneten werden entlang des Halbrunds von links nach rechts (aus Sicht der
 * Kamera/Besucherseite, also aufsteigender Winkel von −116° nach +116°, bei den
 * Regierungsbänken entsprechend außen weiter) in zusammenhängende Parteiblöcke geteilt.
 * Die Blockreihenfolge entspricht exakt der übergebenen Reihenfolge (Aufrufer sortiert
 * nach Übereinstimmung absteigend). Die Sitzanzahl je Block wird nach dem
 * Größte-Rest-Verfahren (Hamilton) aus den normierten Anteilen bestimmt, sodass
 * Summe(Blöcke) = Anzahl Sitze und ein größerer Anteil nie weniger Sitze erhält.
 */

export interface SeatColoringParty {
  partyId: string;
  color: string;
  /** Übereinstimmung in % (≙ Anteil; wird auf Summe 100 % normiert) */
  share: number;
}

/**
 * Sitzverteilung für den Reveal: Anteile je Partei (≙ Übereinstimmung in %), daraus berechnet die
 * Halle, wie viele Abgeordnete (von links nach rechts in Parteiblöcken, Sortierung wie übergeben)
 * die Parteifarbe tragen. Anteile werden normiert (Summe 100 %). Übergang animiert (~1,2 s),
 * bei prefers-reduced-motion sofort.
 */
export interface SeatColoring {
  /** eindeutiger Schlüssel (z. B. 'total' | topicId) – Wechsel löst die Umfärbe-Animation aus */
  key: string;
  parties: SeatColoringParty[];
}

/** Sitzart im Plenarsaal (Hemizykel, Regierungsbank, Besuchertribüne). */
export type SeatKind = 'seat' | 'gov' | 'gallery';

/** Sitzposition im lokalen Saal-Koordinatensystem. */
export interface SeatSpec {
  x: number;
  y: number;
  z: number;
  yaw: number;
  kind: SeatKind;
  color: string;
}

/** Winkel eines Sitzes ab +Z (Grad, positiv = +X-Seite; x = r sin a, z = r cos a). */
export function seatAngleDeg(x: number, z: number): number {
  return (Math.atan2(x, z) * 180) / Math.PI;
}

/** Normiert Anteile auf Summe 1; negative/ungültige Anteile zählen als 0. */
export function normalizeShares(shares: ReadonlyArray<number>): number[] {
  const positive = shares.map((s) => (Number.isFinite(s) && s > 0 ? s : 0));
  const total = positive.reduce((a, b) => a + b, 0);
  if (!(total > 0)) return positive.map(() => 0);
  return positive.map((s) => s / total);
}

/**
 * Größte-Rest-Verfahren (Hamilton): verteilt `totalSeats` Sitze proportional zu den Anteilen.
 * Ergibt immer exakt `totalSeats` Sitze (Summe der Rückgabe) und ist deterministisch
 * (Gleichstand bei den Resten → niedrigerer Index zuerst).
 */
export function apportionSeats(shares: ReadonlyArray<number>, totalSeats: number): number[] {
  const normalized = normalizeShares(shares);
  const seats = Math.max(0, Math.floor(totalSeats));
  const counts = normalized.map(() => 0);
  if (seats === 0 || normalized.every((s) => s === 0)) return counts;

  const quotas = normalized.map((s) => s * seats);
  let assigned = 0;
  for (let i = 0; i < quotas.length; i++) {
    const quota = quotas[i] ?? 0;
    const whole = Math.floor(quota);
    counts[i] = whole;
    assigned += whole;
  }
  let remaining = seats - assigned;
  if (remaining <= 0) return counts;

  const order = quotas
    .map((quota, i) => ({ i, frac: quota - Math.floor(quota) }))
    .sort((a, b) => {
      if (Math.abs(b.frac - a.frac) > 1e-12) return b.frac - a.frac;
      return a.i - b.i;
    });

  let guard = 0;
  while (remaining > 0 && order.length > 0 && guard < seats * Math.max(1, order.length)) {
    const item = order[guard % order.length];
    guard++;
    if (!item) break;
    counts[item.i] = (counts[item.i] ?? 0) + 1;
    remaining--;
  }
  return counts;
}

export interface SeatBlockAssignment {
  /** normierte Anteile (Summe 1; alle 0, wenn keine positiven Anteile) */
  normalized: number[];
  /** Sitzanzahl je Block (Summe = Anzahl zugeordneter Sitze) */
  counts: number[];
  /** Blockindex je Sitz (in Eingabereihenfolge), -1 = kein Block → neutrale Kleidung */
  blockBySeat: Int32Array;
  /** Position innerhalb des Blocks (0 = links, 1 = rechts) für die gestaffelte Welle */
  offsetInBlock: Float32Array;
}

/**
 * Teilt Sitze deterministisch in zusammenhängende Blöcke entlang aufsteigendem Winkel
 * (links → rechts aus Kameraperspektive). `anglesDeg` und `shares` dürfen leer sein;
 * bei nicht-positiver Gesamtsumme bleiben alle Sitze unzugeordnet (−1).
 */
export function assignSeatBlocks(
  anglesDeg: ReadonlyArray<number>,
  shares: ReadonlyArray<number>,
): SeatBlockAssignment {
  const n = anglesDeg.length;
  const normalized = normalizeShares(shares);
  const counts = apportionSeats(normalized, n);
  const blockBySeat = new Int32Array(n);
  blockBySeat.fill(-1);
  const offsetInBlock = new Float32Array(n);
  offsetInBlock.fill(-1);
  if (n === 0 || normalized.every((s) => s === 0)) {
    return { normalized, counts, blockBySeat, offsetInBlock };
  }

  const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => {
    const da = anglesDeg[a] ?? 0;
    const db = anglesDeg[b] ?? 0;
    if (da !== db) return da - db;
    return a - b;
  });

  let cursor = 0;
  for (let block = 0; block < counts.length; block++) {
    const count = counts[block] ?? 0;
    if (count <= 0) continue;
    for (let k = 0; k < count; k++) {
      const seatIndex = order[cursor + k];
      if (seatIndex === undefined) continue;
      blockBySeat[seatIndex] = block;
      offsetInBlock[seatIndex] = count <= 1 ? 0 : k / (count - 1);
    }
    cursor += count;
  }

  return { normalized, counts, blockBySeat, offsetInBlock };
}
