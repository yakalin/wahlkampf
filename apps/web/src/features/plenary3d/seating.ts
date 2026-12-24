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

/** Eingabe für die Umsetz-Planung beim Wechsel der Sitzverteilung. */
export interface SeatChangeInput {
  /** Winkel je Sitz-Slot (Grad, links negativ → rechts positiv) */
  anglesDeg: ReadonlyArray<number>;
  parties: ReadonlyArray<SeatColoringParty>;
  /** Partei-Identität je Figur (null = noch neutral / keine Zuordnung) */
  figureParty: ReadonlyArray<string | null>;
  /** aktueller Sitz-Slot je Figur (Permutation von 0..n-1) */
  slotByFigure: ReadonlyArray<number>;
}

/**
 * Ergebnis der Umsetz-Planung: Jede Figur behält ihre Partei-Identität, wo es geht;
 * überzählige Figuren schrumpfender/weggefallener Parteien wechseln (mit neuer Farbe)
 * zu Parteien, die Sitze dazugewinnen. Zielorte werden so gewählt, dass die Winkel-Distanz
 * (≈ Laufweg entlang des Halbrunds) möglichst klein bleibt. Rein deterministisch.
 */
export interface SeatChangePlan {
  /** neue Pflicht-Partei je Sitz-Slot (null = neutral) */
  requiredBySlot: Array<string | null>;
  /** Ziel-Slot je Figur (Permutation von 0..n-1) */
  slotByFigure: number[];
  /** endgültige Partei-Identität je Figur (Partei des Ziel-Slots) */
  partyByFigure: Array<string | null>;
  /** Figuren, die ihren Platz wechseln (Figurenindex) */
  movers: number[];
  /** Figuren, die sitzen bleiben (Figurenindex) */
  stayers: number[];
}

function angularDistance(a: number, b: number): number {
  return Math.abs(a - b);
}

/**
 * Plant die Umsetzung der Abgeordneten beim Wechsel der Sitzverteilung:
 * - Erste Einfärbung aus neutralem Zustand oder Wechsel nach neutral: keine Bewegung,
 *   die Figuren übernehmen die Partei ihres aktuellen Sitzes (bzw. werden neutral).
 * - Farbige → farbige Verteilung: Figuren, deren Partei am aktuellen Sitz bleibt, bleiben
 *   sitzen. Alle übrigen wechseln Plätze; zuerst werden Figuren mit gleicher Partei auf
 *   den nächstgelegenen freien Sitz ihrer Partei gesetzt, danach füllen die übrigen
 *   Figuren (schrumpfende/wegfallende Parteien) die verbliebenen Sitze (wachsende/neue
 *   Parteien) nach kürzester Winkel-Distanz. Ergibt immer eine Permutation der Slots.
 */
export function planSeatChange(input: SeatChangeInput): SeatChangePlan {
  const { anglesDeg, parties } = input;
  const n = anglesDeg.length;

  const requiredBySlot: Array<string | null> = new Array(n).fill(null);
  if (n > 0 && parties.length > 0) {
    const assignment = assignSeatBlocks(
      anglesDeg,
      parties.map((p) => p.share),
    );
    for (let s = 0; s < n; s++) {
      const block = assignment.blockBySeat[s] ?? -1;
      requiredBySlot[s] = block >= 0 ? (parties[block]?.partyId ?? null) : null;
    }
  }

  const oldSlots = new Array<number>(n);
  const oldParties = new Array<string | null>(n);
  let validPermutation = true;
  const seen = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const s = input.slotByFigure[i];
    const slot = typeof s === 'number' && Number.isInteger(s) && s >= 0 && s < n ? s : i;
    oldSlots[i] = slot;
    if (seen[slot]) validPermutation = false;
    seen[slot] = 1;
    oldParties[i] = input.figureParty[i] ?? null;
  }
  if (!validPermutation) {
    for (let i = 0; i < n; i++) oldSlots[i] = i;
  }

  const anyRequired = requiredBySlot.some((p) => p !== null);
  const hasOldIdentity = oldParties.some((p) => p !== null);

  // Neutral → farbig, farbig → neutral oder leere Halle: alle bleiben an ihrem Platz.
  if (!anyRequired || !hasOldIdentity) {
    const slotByFigure = new Array<number>(n);
    const partyByFigure = new Array<string | null>(n);
    for (let i = 0; i < n; i++) {
      const slot = oldSlots[i] ?? i;
      slotByFigure[i] = slot;
      partyByFigure[i] = requiredBySlot[slot] ?? null;
    }
    return {
      requiredBySlot,
      slotByFigure,
      partyByFigure,
      movers: [],
      stayers: Array.from({ length: n }, (_, i) => i),
    };
  }

  // Farbig → farbig: Sitzbelegung invertieren.
  const occupantBySlot = new Int32Array(n).fill(-1);
  for (let i = 0; i < n; i++) {
    occupantBySlot[oldSlots[i] ?? i] = i;
  }

  const newSlot = new Int32Array(n).fill(-1);
  const destTaken = new Uint8Array(n);
  const figureDone = new Uint8Array(n);

  // 1) Wer mit seiner Partei am Sitz bleiben darf, bleibt sitzen.
  for (let s = 0; s < n; s++) {
    const f = occupantBySlot[s] ?? -1;
    if (f < 0) continue;
    if (requiredBySlot[s] !== null && oldParties[f] === requiredBySlot[s]) {
      newSlot[f] = s;
      destTaken[s] = 1;
      figureDone[f] = 1;
    }
  }

  const angleOfSlot = (slot: number): number => anglesDeg[slot] ?? 0;
  const remainingDests: number[] = [];
  for (let s = 0; s < n; s++) if (!destTaken[s]) remainingDests.push(s);
  const moversUnsorted: number[] = [];
  for (let f = 0; f < n; f++) if (!figureDone[f]) moversUnsorted.push(f);
  // Deterministische Reihenfolge: von links nach rechts (Winkel), dann Figurenindex.
  moversUnsorted.sort((a, b) => {
    const da = angleOfSlot(oldSlots[a] ?? a);
    const db = angleOfSlot(oldSlots[b] ?? b);
    if (da !== db) return da - db;
    return a - b;
  });

  const destUsed = new Uint8Array(n);
  const assignNearest = (f: number, samePartyOnly: boolean, skipOwnSlot: boolean): boolean => {
    const fromSlot = oldSlots[f] ?? f;
    const fromAngle = angleOfSlot(fromSlot);
    const party = oldParties[f];
    let bestSlot = -1;
    let bestDist = Infinity;
    for (const d of remainingDests) {
      if (destUsed[d]) continue;
      if (skipOwnSlot && d === fromSlot) continue;
      if (samePartyOnly && (party === null || requiredBySlot[d] !== party)) continue;
      const dist = angularDistance(fromAngle, angleOfSlot(d));
      if (dist < bestDist - 1e-9 || (Math.abs(dist - bestDist) <= 1e-9 && (bestSlot < 0 || d < bestSlot))) {
        bestDist = dist;
        bestSlot = d;
      }
    }
    if (bestSlot < 0) return false;
    destUsed[bestSlot] = 1;
    newSlot[f] = bestSlot;
    figureDone[f] = 1;
    return true;
  };

  // 2) Gleiche Partei → nächstgelegener freier Sitz dieser Partei (kurze Wege).
  for (const f of moversUnsorted) {
    if (figureDone[f]) continue;
    assignNearest(f, true, true);
  }
  // 3) Überzählige (schrumpfende/wegfallende Parteien) → nächstgelegener freier Sitz
  //    (nicht der eigene Sitz: wer die Partei wechselt, soll auch sichtbar umziehen).
  for (const f of moversUnsorted) {
    if (figureDone[f]) continue;
    if (!assignNearest(f, false, true) && !assignNearest(f, false, false)) {
      // Sollte bei gültiger Permutation nicht vorkommen; sicherer Fallback.
      for (let d = 0; d < n; d++) {
        if (!destUsed[d]) {
          destUsed[d] = 1;
          newSlot[f] = d;
          figureDone[f] = 1;
          break;
        }
      }
    }
  }

  const slotByFigure = new Array<number>(n);
  const partyByFigure = new Array<string | null>(n);
  const movers: number[] = [];
  const stayers: number[] = [];
  for (let i = 0; i < n; i++) {
    const slot = newSlot[i]! >= 0 ? newSlot[i]! : (oldSlots[i] ?? i);
    slotByFigure[i] = slot;
    partyByFigure[i] = requiredBySlot[slot] ?? null;
    if (slot !== oldSlots[i]) movers.push(i);
    else stayers.push(i);
  }

  return { requiredBySlot, slotByFigure, partyByFigure, movers, stayers };
}
