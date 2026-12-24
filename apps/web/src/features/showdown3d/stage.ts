import type { VictoryTemplate } from '@wk/content-schema';
import type {
  BrawlHitEvent,
  BrawlKoEvent,
  BrawlStrikeEvent,
  BrawlTimeline,
  BrawlTimelineEvent,
  ShowdownKoStyle,
  ShowdownMove,
} from '@wk/game-logic';
import {
  MODEL_SCALE,
  cameraFacingYaw,
  clampToRing,
  hashString,
  homeSlots,
  seededRandom,
  type StagedFighter,
} from './resolve';
import { CLIPS, GETUP_DURATION, REACTION_DURATION } from './moves';
import type { AnimAction } from './rig';

export interface RagdollConfig {
  token: number;
  /** Wurzelposition (Boden) zum Startzeitpunkt */
  x: number;
  z: number;
  yaw: number;
  vx: number;
  vy: number;
  vz: number;
  style: ShowdownKoStyle | 'knockdown';
  /** Zeitpunkt auf der Weltuhr, zu dem ein Knockdown wieder aufsteht (null = K.O.) */
  getUpAt: number | null;
  seed: number;
  /** Höhen-Skalierung der Figur */
  scale: number;
}

type TravelKind = 'intro' | 'approach' | 'knock' | 'dodge' | 'toCenter';

interface Travel {
  kind: TravelKind;
  from: { x: number; z: number };
  to: { x: number; z: number };
  start: number;
  duration: number;
  hop: number;
  faceYaw?: number;
}

export interface FighterRuntime {
  data: StagedFighter;
  index: number;
  home: { x: number; z: number };
  homeYaw: number;
  pos: { x: number; z: number };
  yaw: number;
  targetYaw: number;
  /** zusätzliche Sprunghöhe (z. B. über die Seile beim Einlauf) */
  yHop: number;
  phase: number;
  action: AnimAction;
  /** Aktion automatisch zurück zu idle (Weltzeit in Sekunden) */
  actionEnd: number | null;
  ragdoll: RagdollConfig | null;
  ragdollPelvis: [number, number, number];
  travel: Travel | null;
  moveStart: number | null;
  returnStarted: boolean;
  /** Richtung des letzten Treffers (für den Ragdoll-Impuls beim K.O.) */
  lastHitDir: { x: number; z: number } | null;
  /** Sieger-Animation: Pilotmütze sichtbar */
  showPilotGear: boolean;
  /** Im Finale K.O. gegangen – keine Aktionen mehr */
  ko: boolean;
  /** Laufende Annäherung an einen kommenden Schlag */
  approachFor: { time: number; targetId: string } | null;
  /** Idle-Umkreisen */
  idleAngle: number;
  idleRadius: number;
  idleSpeed: number;
}

export interface CameraState {
  focus: { x: number; z: number };
  focusStrength: number;
  focusUntil: number;
  shake: number;
}

export interface ImpactBurst {
  start: number;
  x: number;
  y: number;
  z: number;
  color: string;
  big: boolean;
}

export interface VictoryState {
  template: VictoryTemplate;
  winnerIds: string[];
  tie: boolean;
  caption: string;
  startSec: number;
  animDurationSec: number;
  center: { x: number; z: number };
  color: string;
  textColor: string;
  short: string;
  partyName: string;
}

/** Dauer der individuellen Sieger-Animation (danach Triumphpose). */
export const VICTORY_ANIM_SEC = 5.8;
/** Orbit-Winkelgeschwindigkeit der Siegerkamera (rad/s) */
export const VICTORY_ORBIT_SPEED = 0.13;
export const VICTORY_ORBIT_START = 0.55;

const LOOKAHEAD_SEC = 0.52;
const STAND_DIST = 1.16;
const MIN_SEPARATION = 0.96;
const KNOCKDOWN_GETUP_SEC = 1.35;

const wrapAngle = (a: number): number => {
  let x = a;
  while (x > Math.PI) x -= Math.PI * 2;
  while (x < -Math.PI) x += Math.PI * 2;
  return x;
};

const hitClipHit = (move: ShowdownMove): number => CLIPS[move]?.hit ?? 0.2;
const hitClipDuration = (move: ShowdownMove): number => CLIPS[move]?.duration ?? 0.6;

export class ShowdownWorld {
  readonly seed: string;
  readonly timeline: BrawlTimeline;
  /** Animations- und Timeline-Uhr in Sekunden */
  time = 0;
  /** Benutzer-Tempo (1 oder 2) */
  speed = 1;
  fighters = new Map<string, FighterRuntime>();
  order: string[] = [];
  camera: CameraState = {
    focus: { x: 0, z: 0 },
    focusStrength: 0,
    focusUntil: 0,
    shake: 0,
  };
  bursts: ImpactBurst[] = [];
  ballotRainStart = -1;
  confettiStart = -1;
  victory: VictoryState | null = null;
  triumphStarted = false;
  triumphStart: number | null = null;
  ended = false;
  onEvent: ((ev: BrawlTimelineEvent) => void) | null = null;
  onCue: ((cue: string) => void) | null = null;

  private eventIndex = 0;
  private cueIndex = 0;
  private hitStop = 0;
  private slowmo = 0;
  private slowmoCooldownUntil = 0;
  private cuesFired = new Set<string>();
  private winnerSlots = new Map<string, { x: number; z: number }>();
  private ragdollToken = 0;
  private ragdollVersion = 0;
  private listeners = new Set<() => void>();

  constructor(fighters: StagedFighter[], seed: string, timeline: BrawlTimeline) {
    this.seed = seed;
    this.timeline = timeline;
    const ids: string[] = [];
    fighters.forEach((f, i) => {
      const rt: FighterRuntime = {
        data: f,
        index: i,
        home: { x: 0, z: 0 },
        homeYaw: 0,
        pos: { x: 0, z: 0 },
        yaw: 0,
        targetYaw: 0,
        yHop: 0,
        phase: (hashString(`${seed}:${f.partyId}`) % 628) / 100,
        action: { type: 'hidden', start: 0 },
        actionEnd: null,
        ragdoll: null,
        ragdollPelvis: [0, 0.7, 0],
        travel: null,
        moveStart: null,
        returnStarted: false,
        lastHitDir: null,
        showPilotGear: false,
        ko: false,
        approachFor: null,
        idleAngle: (hashString(`${seed}:angle:${f.partyId}`) % 628) / 100,
        idleRadius: 1.4 + ((hashString(`${seed}:radius:${f.partyId}`) % 100) / 100) * 1.5,
        idleSpeed: (0.16 + ((hashString(`${seed}:speed:${f.partyId}`) % 100) / 100) * 0.18) *
          (((hashString(`${seed}:dir:${f.partyId}`) % 2) === 0 ? 1 : -1)),
      };
      this.fighters.set(f.partyId, rt);
      ids.push(f.partyId);
    });
    this.order = ids;
    this.assignSlots();
  }

  private assignSlots(): void {
    const count = this.order.length;
    const slots = homeSlots(count);
    this.order.forEach((id, i) => {
      const rt = this.fighters.get(id);
      const slot = slots[i];
      if (!rt || !slot) return;
      rt.home = { x: slot.x, z: slot.z };
      rt.homeYaw = cameraFacingYaw(slot.x, slot.z);
      rt.pos = { x: slot.x, z: slot.z };
      rt.yaw = rt.homeYaw;
      rt.targetYaw = rt.homeYaw;
      rt.ragdollPelvis = [slot.x, 0.7, slot.z];
    });
  }

  /* ---------------- Subscription für Ragdoll-Mounts ---------------- */

  subscribeRagdolls(cb: () => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  getRagdollVersion(): number {
    return this.ragdollVersion;
  }

  private notifyRagdolls(): void {
    this.ragdollVersion++;
    for (const cb of this.listeners) cb();
  }

  setSpeed(speed: number): void {
    this.speed = Math.max(0.25, Math.min(4, speed));
  }

  getTimeMs(): number {
    return this.time * 1000;
  }

  reportRagdollPelvis(fighterId: string, x: number, y: number, z: number): void {
    const rt = this.fighters.get(fighterId);
    if (rt && rt.ragdoll) rt.ragdollPelvis = [x, y, z];
  }

  /* ---------------- Helfer ---------------- */

  private startTravel(
    rt: FighterRuntime,
    kind: TravelKind,
    to: { x: number; z: number },
    duration: number,
    hop: number,
    faceYaw?: number,
  ): void {
    const from = { ...rt.pos };
    const clampedTo = clampToRing(to.x, to.z, 0.72);
    rt.travel = {
      kind,
      from,
      to: clampedTo,
      start: this.time,
      duration: Math.max(0.06, duration),
      hop,
      faceYaw,
    };
    const dx = clampedTo.x - from.x;
    const dz = clampedTo.z - from.z;
    if (Math.hypot(dx, dz) > 0.06) rt.targetYaw = Math.atan2(dx, dz);
  }

  private face(rt: FighterRuntime, x: number, z: number): void {
    const dx = x - rt.pos.x;
    const dz = z - rt.pos.z;
    if (Math.hypot(dx, dz) > 0.01) rt.targetYaw = Math.atan2(dx, dz);
  }

  private placeNear(attacker: FighterRuntime, defender: FighterRuntime, standDist = STAND_DIST): void {
    const dx = defender.pos.x - attacker.pos.x;
    const dz = defender.pos.z - attacker.pos.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 1.72) {
      const ux = dist > 0.001 ? dx / dist : 0;
      const uz = dist > 0.001 ? dz / dist : 1;
      const target = clampToRing(
        defender.pos.x - ux * (standDist * 0.72),
        defender.pos.z - uz * (standDist * 0.72),
        0.78,
      );
      attacker.pos = { x: target.x, z: target.z };
      attacker.travel = null;
    } else if (dist < 0.72) {
      // zu dicht: minimal Abstand halten
      const ux = dist > 0.001 ? dx / dist : 0;
      const uz = dist > 0.001 ? dz / dist : 1;
      const target = clampToRing(defender.pos.x - ux * 0.85, defender.pos.z - uz * 0.85, 0.78);
      attacker.pos = { x: target.x, z: target.z };
    }
  }

  private spawnBurst(x: number, y: number, z: number, color: string, big: boolean): void {
    this.bursts.push({ start: this.time, x, y, z, color, big });
    if (this.bursts.length > 10) this.bursts.shift();
  }

  private cueOnce(key: string, condition: boolean, cue: string): void {
    if (!condition || this.cuesFired.has(key)) return;
    this.cuesFired.add(key);
    this.onCue?.(cue);
  }

  /* ---------------- Timeline-Abarbeitung ---------------- */

  private handleCue(ev: BrawlTimelineEvent): void {
    if (ev.time <= 0) return;
    const timeSec = ev.time / 1000;
    if (ev.type === 'hit' || ev.type === 'block' || ev.type === 'dodge') {
      this.cueStrike(ev.attackerId, ev.defenderId, timeSec);
    } else if (ev.type === 'ko' && ev.attackerId) {
      this.cueStrike(ev.attackerId, ev.fighterId, timeSec, 1.25);
    }
  }

  private cueStrike(attackerId: string, targetId: string, strikeTime: number, standDist = STAND_DIST): void {
    const atk = this.fighters.get(attackerId);
    const tgt = this.fighters.get(targetId);
    if (!atk || !tgt || atk.ragdoll || atk.ko || tgt.ragdoll || tgt.ko) return;
    if (this.victory) return;
    const dx = tgt.pos.x - atk.pos.x;
    const dz = tgt.pos.z - atk.pos.z;
    const dist = Math.hypot(dx, dz);
    const prev = atk.approachFor;
    if (prev && prev.targetId === targetId && strikeTime >= prev.time) {
      const delta = strikeTime - prev.time;
      if (delta < 1.6) {
        // Kombo-Folgeschlag: Angreifer bleibt am Ziel
        atk.approachFor = { time: strikeTime, targetId };
        this.face(atk, tgt.pos.x, tgt.pos.z);
        return;
      }
    }
    atk.approachFor = { time: strikeTime, targetId };
    const faceYaw = Math.atan2(dx, dz);
    atk.targetYaw = faceYaw;
    // Zielposition: schräg vor dem Gegner, mit etwas Winkel, damit sie sich nicht stapeln
    const angle = Math.atan2(dx, dz);
    const side = ((atk.index % 2 === 0 ? 1 : -1) * Math.PI) / 9;
    const targetPos = clampToRing(
      tgt.pos.x - Math.sin(angle + side) * standDist,
      tgt.pos.z - Math.cos(angle + side) * standDist,
      0.76,
    );
    const travelDist = Math.hypot(targetPos.x - atk.pos.x, targetPos.z - atk.pos.z);
    if (travelDist > 0.24) {
      if (atk.action.type !== 'run' && atk.action.type !== 'hit') {
        atk.action = { type: 'run', start: this.time };
        atk.actionEnd = null;
      }
      this.startTravel(
        atk,
        'approach',
        targetPos,
        Math.min(0.42, Math.max(0.12, travelDist / 7.2)),
        travelDist > 1.4 ? 0.12 : 0.04,
        faceYaw,
      );
    } else {
      atk.travel = null;
    }
    if (!tgt.travel && tgt.action.type === 'idle') {
      this.face(tgt, atk.pos.x, atk.pos.z);
    }
  }

  private dispatch(ev: BrawlTimelineEvent): void {
    switch (ev.type) {
      case 'intro':
        this.playIntro(ev.order);
        break;
      case 'round_start':
        break;
      case 'hit':
        this.fireHit(ev);
        break;
      case 'block':
      case 'dodge':
        this.fireStrikeReaction(ev);
        break;
      case 'tie':
        this.triggerTie(ev.fighterIds);
        break;
      case 'finale':
        this.camera.focus = { x: 0, z: 0 };
        this.camera.focusStrength = 0.55;
        this.camera.focusUntil = this.time + 1.1;
        break;
      case 'ko':
        this.fireKo(ev);
        break;
      case 'victory':
        this.startVictory(ev.winnerIds);
        break;
      case 'end':
        this.ended = true;
        break;
    }
    this.onEvent?.(ev);
  }

  private playIntro(order: string[]): void {
    this.order.forEach((id) => {
      const rt = this.fighters.get(id);
      if (!rt) return;
      const delayIdx = Math.max(0, order.indexOf(id));
      const entry = { x: rt.home.x * 1.15 + (delayIdx % 2 === 0 ? -0.45 : 0.45), z: -5.4 };
      rt.pos = { ...entry };
      rt.travel = null;
      rt.ragdoll = null;
      rt.ko = false;
      rt.actionEnd = null;
      rt.showPilotGear = false;
      rt.moveStart = null;
      rt.returnStarted = false;
      rt.approachFor = null;
      const delay = 0.12 + delayIdx * 0.28;
      rt.action = { type: 'run', start: this.time, delay };
      rt.travel = {
        kind: 'intro',
        from: { ...entry },
        to: { ...rt.home },
        start: this.time + delay,
        duration: 1.25,
        hop: 0.62,
        faceYaw: rt.homeYaw,
      };
      const dx = rt.home.x - entry.x;
      const dz = rt.home.z - entry.z;
      rt.targetYaw = Math.atan2(dx, dz);
      rt.yaw = rt.targetYaw;
      rt.ragdollPelvis = [rt.home.x, 0.7, rt.home.z];
    });
    this.camera.focusStrength = 0;
    this.camera.shake = 0.14;
    this.ballotRainStart = -1;
    this.confettiStart = -1;
  }

  private fireAtkClip(atk: FighterRuntime, move: ShowdownMove): void {
    const hitAt = hitClipHit(move);
    const dur = hitClipDuration(move);
    atk.action = { type: 'move', move, start: this.time - hitAt + 0.025 };
    atk.moveStart = this.time;
    atk.actionEnd = this.time + Math.max(0.16, dur - hitAt) + 0.12;
    atk.returnStarted = false;
  }

  private fireHit(ev: BrawlHitEvent): void {
    const atk = this.fighters.get(ev.attackerId);
    const def = this.fighters.get(ev.defenderId);
    if (!atk || !def || def.ragdoll || def.ko || this.victory) return;
    this.placeNear(atk, def);
    const dx = def.pos.x - atk.pos.x;
    const dz = def.pos.z - atk.pos.z;
    const dist = Math.hypot(dx, dz);
    const dir = dist > 0.001 ? { x: dx / dist, z: dz / dist } : { x: 0, z: 1 };
    atk.targetYaw = Math.atan2(dir.x, dir.z);
    atk.travel = null;
    this.fireAtkClip(atk, ev.move);

    def.lastHitDir = dir;
    def.targetYaw = Math.atan2(-dir.x, -dir.z);
    def.travel = null;
    const height = def.data.appearance.height;
    const impactPos = {
      x: (atk.pos.x + def.pos.x) / 2,
      y: 1.28 * height,
      z: (atk.pos.z + def.pos.z) / 2,
    };

    this.hitStop = Math.max(this.hitStop, ev.big ? 0.055 : 0.028);
    this.camera.shake = Math.max(this.camera.shake, ev.big ? 0.62 : ev.counter ? 0.38 : 0.26);
    this.camera.focus = { x: (atk.pos.x + def.pos.x) / 2, z: (atk.pos.z + def.pos.z) / 2 };
    this.camera.focusStrength = Math.max(
      this.camera.focusStrength,
      ev.big ? 1.0 : ev.counter ? 0.82 : 0.5,
    );
    this.camera.focusUntil = this.time + (ev.big ? 1.6 : 1.05);
    this.spawnBurst(impactPos.x, impactPos.y, impactPos.z, ev.big ? '#ffe07a' : '#ffd166', ev.big);

    if (ev.big) {
      if (this.time >= this.slowmoCooldownUntil) {
        this.slowmo = Math.max(this.slowmo, 0.2);
        this.slowmoCooldownUntil = this.time + 0.75;
      }
      if (ev.reaction === 'knockdown') {
        this.spawnRagdoll(def, dir, 'knockdown', this.time + KNOCKDOWN_GETUP_SEC);
        return;
      }
      if (ev.reaction === 'knockback') {
        def.action = { type: 'hit', start: this.time, reaction: 'knockback' };
        def.actionEnd = this.time + REACTION_DURATION.knockback;
        const to = clampToRing(def.pos.x + dir.x * 0.95, def.pos.z + dir.z * 0.95, 0.78);
        this.startTravel(def, 'knock', to, 0.32, 0.14, Math.atan2(-dir.x, -dir.z));
        return;
      }
    }
    def.action = { type: 'hit', start: this.time, reaction: 'stagger' };
    def.actionEnd = this.time + REACTION_DURATION.stagger;
    const to = clampToRing(def.pos.x + dir.x * 0.3, def.pos.z + dir.z * 0.3, 0.78);
    this.startTravel(def, 'knock', to, 0.22, 0.04, Math.atan2(-dir.x, -dir.z));
  }

  private fireStrikeReaction(ev: BrawlStrikeEvent): void {
    const atk = this.fighters.get(ev.attackerId);
    const def = this.fighters.get(ev.defenderId);
    if (!atk || !def || atk.ragdoll || atk.ko || def.ragdoll || def.ko || this.victory) return;
    this.placeNear(atk, def);
    const dx = def.pos.x - atk.pos.x;
    const dz = def.pos.z - atk.pos.z;
    const dist = Math.hypot(dx, dz);
    const dir = dist > 0.001 ? { x: dx / dist, z: dz / dist } : { x: 0, z: 1 };
    atk.targetYaw = Math.atan2(dir.x, dir.z);
    atk.travel = null;
    this.fireAtkClip(atk, ev.move);

    def.targetYaw = Math.atan2(-dir.x, -dir.z);
    if (ev.type === 'block') {
      def.action = { type: 'guard', start: this.time };
      def.actionEnd = this.time + 0.5;
      def.travel = null;
      this.spawnBurst(
        (atk.pos.x + def.pos.x) / 2,
        1.15 * def.data.appearance.height,
        (atk.pos.z + def.pos.z) / 2,
        '#bcd8ff',
        false,
      );
      this.camera.shake = Math.max(this.camera.shake, 0.14);
      this.camera.focus = { x: (atk.pos.x + def.pos.x) / 2, z: (atk.pos.z + def.pos.z) / 2 };
      this.camera.focusStrength = Math.max(this.camera.focusStrength, 0.36);
      this.camera.focusUntil = this.time + 0.8;
    } else {
      def.action = { type: 'dodge', start: this.time };
      def.actionEnd = this.time + 0.4;
      // Seitlicher Ausweichschritt
      const perp = { x: -dir.z, z: dir.x };
      const sideSign =
        Math.hypot(def.pos.x, def.pos.z) > 0.4
          ? perp.x * def.pos.x + perp.z * def.pos.z >= 0
            ? 1
            : -1
          : def.index % 2 === 0
            ? 1
            : -1;
      const to = clampToRing(
        def.pos.x + perp.x * sideSign * 0.55 + dir.x * 0.12,
        def.pos.z + perp.z * sideSign * 0.55 + dir.z * 0.12,
        0.76,
      );
      this.startTravel(def, 'dodge', to, 0.26, 0.07, Math.atan2(-dir.x, -dir.z));
      this.camera.focus = { x: (atk.pos.x + def.pos.x) / 2, z: (atk.pos.z + def.pos.z) / 2 };
      this.camera.focusStrength = Math.max(this.camera.focusStrength, 0.32);
      this.camera.focusUntil = this.time + 0.75;
    }
  }

  private triggerTie(fighterIds: string[]): void {
    if (this.victory) return;
    for (const id of fighterIds) {
      const rt = this.fighters.get(id);
      if (!rt || rt.ragdoll || rt.ko) continue;
      if (rt.action.type === 'victory' || rt.action.type === 'triumph') continue;
      rt.action = { type: 'tie', start: this.time };
      rt.actionEnd = this.time + 0.85;
      rt.travel = null;
      if (fighterIds.length === 2) {
        const otherId = fighterIds.find((x) => x !== id);
        const other = otherId ? this.fighters.get(otherId) : undefined;
        if (other) rt.targetYaw = Math.atan2(other.pos.x - rt.pos.x, other.pos.z - rt.pos.z);
      } else {
        rt.targetYaw = cameraFacingYaw(rt.pos.x, rt.pos.z);
      }
    }
    this.camera.focus = { x: 0, z: 0 };
    this.camera.focusStrength = Math.max(this.camera.focusStrength, 0.45);
    this.camera.focusUntil = this.time + 0.9;
  }

  private fireKo(ev: BrawlKoEvent): void {
    const victim = this.fighters.get(ev.fighterId);
    if (!victim) return;
    const attacker = ev.attackerId ? this.fighters.get(ev.attackerId) : null;
    let dir: { x: number; z: number };
    if (attacker) {
      this.placeNear(attacker, victim, 1.22);
      const dx = victim.pos.x - attacker.pos.x;
      const dz = victim.pos.z - attacker.pos.z;
      const d = Math.hypot(dx, dz) || 1;
      const radialLen = Math.hypot(victim.pos.x, victim.pos.z);
      const rx = radialLen > 0.4 ? victim.pos.x / radialLen : 0;
      const rz = radialLen > 0.4 ? victim.pos.z / radialLen : 1;
      dir = {
        x: dx / d * 0.45 + rx * 0.78,
        z: dz / d * 0.45 + rz * 0.78,
      };
      const dl = Math.hypot(dir.x, dir.z) || 1;
      dir = { x: dir.x / dl, z: dir.z / dl };
      attacker.targetYaw = Math.atan2(dx, dz);
      attacker.travel = null;
      this.fireAtkClip(attacker, ev.move ?? 'body_slam');
      attacker.actionEnd = this.time + 0.75;
    } else {
      const radialLen = Math.hypot(victim.pos.x, victim.pos.z);
      dir =
        radialLen > 0.3
          ? { x: victim.pos.x / radialLen, z: victim.pos.z / radialLen }
          : { x: 0, z: 1 };
    }
    victim.ko = true;
    victim.lastHitDir = dir;
    victim.showPilotGear = false;
    victim.actionEnd = null;
    victim.travel = null;
    victim.approachFor = null;
    this.camera.shake = Math.max(this.camera.shake, 0.72);
    this.camera.focus = { x: victim.pos.x, z: victim.pos.z };
    this.camera.focusStrength = Math.max(this.camera.focusStrength, 1.08);
    this.camera.focusUntil = this.time + 1.9;
    if (this.time >= this.slowmoCooldownUntil) {
      this.slowmo = Math.max(this.slowmo, 0.4);
      this.slowmoCooldownUntil = this.time + 1.0;
    }
    this.hitStop = Math.max(this.hitStop, 0.06);
    this.spawnBurst(
      victim.pos.x,
      1.35 * victim.data.appearance.height,
      victim.pos.z,
      '#fff0b0',
      true,
    );
    this.spawnRagdoll(victim, dir, ev.koStyle, null);
    if (this.ballotRainStart < 0) this.ballotRainStart = this.time;
  }

  private startVictory(winnerIds: string[]): void {
    const winners = winnerIds
      .map((id) => this.fighters.get(id))
      .filter((f): f is FighterRuntime => Boolean(f));
    if (winners.length === 0) return;
    const first = winners[0]!;
    const tie = winners.length > 1;
    const template: VictoryTemplate = tie
      ? 'generic_dance'
      : first.data.victory?.template ?? 'generic_dance';
    const caption = tie ? 'KOALITIONSVERHANDLUNGEN!' : first.data.victory?.caption ?? 'Siegertanz!';
    this.victory = {
      template,
      winnerIds: winners.map((w) => w.data.partyId),
      tie,
      caption,
      startSec: this.time,
      animDurationSec: VICTORY_ANIM_SEC,
      center: { x: 0, z: 0.05 },
      color: first.data.color,
      textColor: first.data.textColor,
      short: first.data.short,
      partyName: first.data.partyName,
    };
    this.triumphStarted = false;
    this.triumphStart = null;
    this.cuesFired.clear();
    this.camera.focusStrength = 0;
    this.camera.focusUntil = 0;
    this.confettiStart = this.time;
    if (this.ballotRainStart < 0) this.ballotRainStart = this.time;

    this.winnerSlots.clear();
    const count = winners.length;
    // Bei Gleichstand stehen beide Sieger für die gesamte Orbitfahrt nebeneinander
    // (Versatz senkrecht zur mittleren Kamerarichtung).
    const midAngle = VICTORY_ORBIT_START + VICTORY_ORBIT_SPEED * 7.5;
    const rightX = Math.cos(midAngle);
    const rightZ = -Math.sin(midAngle);
    winners.forEach((rt, i) => {
      const offset = count === 1 ? 0 : (i - (count - 1) / 2) * 1.95;
      const slot = clampToRing(
        this.victory!.center.x + rightX * offset,
        this.victory!.center.z + rightZ * offset,
        0.9,
      );
      this.winnerSlots.set(rt.data.partyId, slot);
      rt.ko = false;
      rt.ragdoll = null;
      rt.showPilotGear = false;
      rt.approachFor = null;
      rt.travel = null;
      rt.actionEnd = null;
      rt.action = { type: 'run', start: this.time };
      const faceYaw = cameraFacingYaw(slot.x, slot.z);
      const dist = Math.hypot(slot.x - rt.pos.x, slot.z - rt.pos.z);
      this.startTravel(
        rt,
        'toCenter',
        slot,
        Math.min(0.62, Math.max(0.22, dist / 4.5)),
        0.18,
        faceYaw,
      );
    });
    // Alle übrigen (nicht K.O.) schauen zur Mitte
    for (const rt of this.fighters.values()) {
      if (this.winnerSlots.has(rt.data.partyId) || rt.ragdoll || rt.ko) continue;
      rt.travel = null;
      rt.action = { type: 'cheer', start: this.time };
      rt.actionEnd = this.time + 2.2;
      rt.targetYaw = cameraFacingYaw(rt.pos.x, rt.pos.z);
    }
  }

  private updateVictory(): void {
    const v = this.victory;
    if (!v) return;
    const elapsed = this.time - v.startSec;
    for (const id of v.winnerIds) {
      const rt = this.fighters.get(id);
      if (!rt) continue;
      if (v.template === 'pilot_flyby' && elapsed > 0.3) rt.showPilotGear = true;
    }
    if (v.template === 'pilot_flyby') {
      this.cueOnce('plane-1', elapsed >= 0.9, 'plane');
      this.cueOnce('plane-2', elapsed >= 2.8, 'plane');
      this.cueOnce('plane-3', elapsed >= 4.6, 'plane');
    } else if (v.template === 'deadpan_doppelwumms') {
      this.cueOnce('wumms-1', elapsed >= 2.0, 'wumms');
      this.cueOnce('wumms-2', elapsed >= 3.0, 'wumms');
    } else if (v.template === 'alphorn') {
      this.cueOnce('horn-1', elapsed >= 0.42, 'alphorn');
      this.cueOnce('horn-2', elapsed >= 2.8, 'alphorn');
      const bellTimes = [1.25, 1.72, 2.18, 3.65, 4.15, 4.6];
      bellTimes.forEach((bt, i) => this.cueOnce(`bell-${i}`, elapsed >= bt, 'cowbell'));
    } else if (v.template === 'selfie_viral') {
      this.cueOnce('shutter-1', elapsed >= 0.4, 'shutter');
      this.cueOnce('shutter-2', elapsed >= 1.75, 'shutter');
      this.cueOnce('shutter-3', elapsed >= 3.2, 'shutter');
    } else if (v.template === 'kitchen_table') {
      this.cueOnce('table-pop', elapsed >= 0.12, 'pop');
    } else {
      this.cueOnce('dance-1', elapsed >= 0.15, 'party');
    }

    if (elapsed >= v.animDurationSec && !this.triumphStarted) {
      this.triumphStarted = true;
      this.triumphStart = this.time;
      for (const id of v.winnerIds) {
        const rt = this.fighters.get(id);
        if (!rt) continue;
        const slot = this.winnerSlots.get(id) ?? v.center;
        rt.pos = { ...slot };
        rt.travel = null;
        rt.yHop = 0;
        rt.action = { type: 'triumph', start: this.time };
        rt.actionEnd = null;
        rt.targetYaw = cameraFacingYaw(slot.x, slot.z);
        rt.showPilotGear = false;
      }
      this.camera.shake = Math.max(this.camera.shake, 0.22);
      this.onCue?.('triumph');
    }
  }

  /* ---------------- Ragdoll ---------------- */

  private spawnRagdoll(
    rt: FighterRuntime,
    dir: { x: number; z: number },
    style: ShowdownKoStyle | 'knockdown',
    getUpAt: number | null,
  ): void {
    const token = ++this.ragdollToken;
    const seed = hashString(`${this.seed}:${rt.data.partyId}:${token}`);
    const rnd = seededRandom(seed);
    const jitter = (rnd() - 0.5) * 0.5;
    const ang = Math.atan2(dir.z, dir.x) + jitter;
    const dx = Math.cos(ang);
    const dz = Math.sin(ang);
    let speed: number;
    let up: number;
    if (style === 'knockdown') {
      speed = 2.6;
      up = 2.1;
    } else if (style === 'ko_launch') {
      speed = 4.2;
      up = 3.9;
    } else {
      speed = 2.2;
      up = 1.5;
    }
    rt.ragdoll = {
      token,
      x: rt.pos.x,
      z: rt.pos.z,
      yaw: rt.yaw,
      vx: dx * speed,
      vz: dz * speed,
      vy: up,
      style,
      getUpAt,
      seed,
      scale: rt.data.appearance.height * MODEL_SCALE,
    };
    rt.ragdollPelvis = [
      rt.pos.x,
      0.72 * rt.data.appearance.height * MODEL_SCALE,
      rt.pos.z,
    ];
    rt.action = { type: 'down', start: this.time };
    rt.actionEnd = null;
    rt.travel = null;
    rt.moveStart = null;
    rt.returnStarted = false;
    rt.approachFor = null;
    rt.yHop = 0;
    this.notifyRagdolls();
  }

  /* ---------------- Frame-Update ---------------- */

  advance(deltaReal: number): void {
    const real = Math.min(Math.max(deltaReal, 0), 0.2);
    this.camera.shake = Math.max(0, this.camera.shake - real * 2.2);
    if (this.camera.focusStrength > 0 && this.time > this.camera.focusUntil) {
      this.camera.focusStrength = Math.max(0, this.camera.focusStrength - real * 1.6);
    }
    let dt: number;
    if (this.hitStop > 0) {
      this.hitStop = Math.max(0, this.hitStop - real);
      dt = 0;
    } else {
      let rate = this.speed;
      if (this.slowmo > 0) {
        this.slowmo = Math.max(0, this.slowmo - real);
        rate *= 0.34;
      }
      dt = real * rate;
    }
    if (dt <= 0) {
      // Kamera/Props trotzdem rechtzeitig aktualisieren? Zeit steht bei Hit-Stop.
      return;
    }
    this.time += dt;

    // Events mit Vorlauf (Annäherung) und zum exakten Zeitpunkt abarbeiten
    const events = this.timeline.events;
    while (this.cueIndex < events.length) {
      const ev = events[this.cueIndex]!;
      if (ev.time / 1000 > this.time + LOOKAHEAD_SEC) break;
      this.handleCue(ev);
      this.cueIndex++;
    }
    while (this.eventIndex < events.length) {
      const ev = events[this.eventIndex]!;
      if (ev.time / 1000 > this.time + 1e-6) break;
      this.eventIndex++;
      this.dispatch(ev);
    }

    // Victory-Timing (Cues, Übergang zur Triumphpose)
    this.updateVictory();

    // Impact-Bursts aufräumen
    if (this.bursts.length > 0) {
      this.bursts = this.bursts.filter((b) => this.time - b.start < 0.7);
    }

    // Figuren bewegen / animieren
    const live: FighterRuntime[] = [];
    for (const rt of this.fighters.values()) {
      if (rt.ragdoll) {
        if (rt.ragdoll.getUpAt !== null && this.time >= rt.ragdoll.getUpAt) {
          const [px, , pz] = rt.ragdollPelvis;
          const clamped = clampToRing(px, pz, 0.95);
          rt.pos = clamped;
          rt.yHop = 0;
          rt.ragdoll = null;
          rt.action = { type: 'getup', start: this.time };
          rt.actionEnd = this.time + GETUP_DURATION;
          rt.targetYaw = cameraFacingYaw(rt.pos.x, rt.pos.z);
          rt.yaw = rt.targetYaw;
          rt.travel = null;
          rt.approachFor = null;
          rt.ko = false;
          this.notifyRagdolls();
        }
        continue;
      }
      if (rt.ko) continue;

      if (rt.travel) {
        const tr = rt.travel;
        if (this.time >= tr.start) {
          const u = Math.min(1, (this.time - tr.start) / tr.duration);
          const e = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
          rt.pos.x = tr.from.x + (tr.to.x - tr.from.x) * e;
          rt.pos.z = tr.from.z + (tr.to.z - tr.from.z) * e;
          rt.yHop = tr.hop > 0 ? Math.sin(Math.PI * u) * tr.hop : 0;
          if (u >= 1) this.completeTravel(rt, tr);
        }
      } else if (rt.action.type !== 'down') {
        rt.yHop = 0;
      }

      // Idle-Umkreisen: alle Figuren bleiben in Bewegung
      if (
        !rt.travel &&
        rt.action.type === 'idle' &&
        !this.victory &&
        this.time > 0.8
      ) {
        rt.idleAngle += rt.idleSpeed * dt;
        const wobble = 1 + Math.sin(this.time * 0.35 + rt.phase) * 0.14;
        const r = rt.idleRadius * wobble;
        const tx = Math.cos(rt.idleAngle) * r;
        const tz = Math.sin(rt.idleAngle) * r * 0.68;
        const dx = tx - rt.pos.x;
        const dz = tz - rt.pos.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.03) {
          const step = Math.min(d, 1.05 * dt);
          rt.pos.x += (dx / d) * step;
          rt.pos.z += (dz / d) * step;
          rt.targetYaw = Math.atan2(dx, dz);
        }
      }

      // Aktionsende
      if (
        rt.actionEnd !== null &&
        this.time >= rt.actionEnd &&
        !rt.travel
      ) {
        rt.action = { type: 'idle', start: this.time };
        rt.actionEnd = null;
      }

      const clamped = clampToRing(rt.pos.x, rt.pos.z, 0.74);
      rt.pos.x = clamped.x;
      rt.pos.z = clamped.z;
      live.push(rt);
    }

    // Kollisionsvermeidung: Figuren laufen nicht ineinander
    for (let i = 0; i < live.length; i++) {
      for (let j = i + 1; j < live.length; j++) {
        const a = live[i]!;
        const b = live[j]!;
        let dx = b.pos.x - a.pos.x;
        let dz = b.pos.z - a.pos.z;
        let d = Math.hypot(dx, dz);
        if (d < 0.0001) {
          dx = 0.01;
          dz = 0.01;
          d = 0.014;
        }
        if (d < MIN_SEPARATION) {
          const push = (MIN_SEPARATION - d) * 0.5;
          const ux = dx / d;
          const uz = dz / d;
          // Wer gerade läuft/angreift, weicht etwas weniger aus
          const aWeight = a.travel ? 0.35 : 0.5;
          const bWeight = b.travel ? 0.35 : 0.5;
          const total = aWeight + bWeight;
          const aPush = (push * 2 * aWeight) / total;
          const bPush = (push * 2 * bWeight) / total;
          const pa = clampToRing(a.pos.x - ux * aPush, a.pos.z - uz * aPush, 0.74);
          const pb = clampToRing(b.pos.x + ux * bPush, b.pos.z + uz * bPush, 0.74);
          a.pos.x = pa.x;
          a.pos.z = pa.z;
          b.pos.x = pb.x;
          b.pos.z = pb.z;
        }
      }
    }

    // Blickrichtung weich nachführen
    for (const rt of this.fighters.values()) {
      if (rt.ragdoll) continue;
      const diff = wrapAngle(rt.targetYaw - rt.yaw);
      rt.yaw += diff * Math.min(1, dt * 10);
      if (this.victory && this.victory.winnerIds.includes(rt.data.partyId)) {
        // Sieger schauen immer zur Kamera (Orbit)
        const t = this.time - this.victory.startSec;
        const angle = t * VICTORY_ORBIT_SPEED + VICTORY_ORBIT_START;
        const cx = Math.sin(angle) * 5.4;
        const cz = Math.cos(angle) * 5.4;
        rt.targetYaw = Math.atan2(cx - rt.pos.x, cz - rt.pos.z);
      }
    }

  }

  private completeTravel(rt: FighterRuntime, tr: Travel): void {
    rt.travel = null;
    rt.yHop = 0;
    rt.pos = { ...tr.to };
    switch (tr.kind) {
      case 'intro':
        rt.action = { type: 'idle', start: this.time };
        rt.actionEnd = null;
        rt.targetYaw = rt.homeYaw;
        break;
      case 'approach':
        if (rt.action.type === 'run') {
          rt.action = { type: 'idle', start: this.time };
          rt.actionEnd = null;
        }
        if (tr.faceYaw !== undefined) rt.targetYaw = tr.faceYaw;
        break;
      case 'knock':
      case 'dodge':
        if (tr.faceYaw !== undefined) rt.targetYaw = tr.faceYaw;
        break;
      case 'toCenter': {
        const v = this.victory;
        if (v && v.winnerIds.includes(rt.data.partyId)) {
          rt.action = { type: 'victory', start: v.startSec, template: v.template, tie: v.tie };
          rt.actionEnd = null;
          rt.targetYaw = cameraFacingYaw(rt.pos.x, rt.pos.z);
        } else {
          rt.action = { type: 'idle', start: this.time };
          rt.actionEnd = null;
        }
        break;
      }
    }
  }
}
