import type { ShowdownKoStyle, ShowdownMove, ShowdownReaction } from '@wk/game-logic';
import {
  MODEL_SCALE,
  cameraFacingYaw,
  clampToRing,
  hashString,
  homeSlots,
  seededRandom,
  type StagedFighter,
} from './resolve';
import { CLIPS, GETUP_DURATION, REACTION_DURATION, TIE_DURATION } from './moves';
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

type TravelKind = 'intro' | 'approach' | 'return' | 'knock';

interface Travel {
  kind: TravelKind;
  from: { x: number; z: number };
  to: { x: number; z: number };
  start: number;
  duration: number;
  hop: number;
}

interface PendingHit {
  defenderId: string;
  move: ShowdownMove;
  reaction: ShowdownReaction;
  damage: number;
  hitAt: number;
  dir: { x: number; z: number };
  fired: boolean;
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
  hp: number;
  ragdoll: RagdollConfig | null;
  ragdollPelvis: [number, number, number];
  travel: Travel | null;
  pendingHit: PendingHit | null;
  moveStart: number | null;
  returnStarted: boolean;
  /** Richtung des letzten Treffers (für den Ragdoll-Impuls beim K.O.) */
  lastHitDir: { x: number; z: number } | null;
}

export type CameraMode = 'wide' | 'attack' | 'orbit';

export interface CameraState {
  mode: CameraMode;
  focus: { x: number; y: number; z: number };
  returnAt: number;
  orbitCenter: { x: number; z: number };
  orbitStart: number;
  shake: number;
}

export interface ImpactInfo {
  kind: 'hit' | 'ko';
  attackerId: string;
  defenderId: string;
  move?: ShowdownMove;
  reaction?: ShowdownReaction;
  koStyle?: ShowdownKoStyle;
  damage?: number;
  position: { x: number; y: number; z: number };
}

export interface RagdollUpdate {
  fighterId: string;
  pelvis: [number, number, number];
}

const wrapAngle = (a: number): number => {
  let x = a;
  while (x > Math.PI) x -= Math.PI * 2;
  while (x < -Math.PI) x += Math.PI * 2;
  return x;
};

/** Bewegliche, rein kosmetische Welt der 3D-Bühne (unabhängig vom ShowdownScript-Timing). */
export class ShowdownWorld {
  readonly seed: string;
  /** Animationsuhr (sekundenbasiert, pausiert bei Hit-Stop) */
  time = 0;
  speed = 1;
  hitStop = 0;
  fighters = new Map<string, FighterRuntime>();
  order: string[] = [];
  camera: CameraState = {
    mode: 'wide',
    focus: { x: 0, y: 1.05, z: 0 },
    returnAt: 0,
    orbitCenter: { x: 0, z: 0 },
    orbitStart: 0,
    shake: 0,
  };
  ballotRainStart = -1;
  confettiStart = -1;
  onImpact: ((info: ImpactInfo) => void) | null = null;

  private ragdollToken = 0;
  private ragdollVersion = 0;
  private listeners = new Set<() => void>();

  constructor(fighters: StagedFighter[], seed: string) {
    this.seed = seed;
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
        hp: 100,
        ragdoll: null,
        ragdollPelvis: [0, 0.7, 0],
        travel: null,
        pendingHit: null,
        moveStart: null,
        returnStarted: false,
        lastHitDir: null,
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

  /* ---------------- Ragdoll-Subscription ---------------- */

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

  /* ---------------- Zustands-Helfer ---------------- */

  setHp(hp: Record<string, number>): void {
    for (const [id, rt] of this.fighters) {
      if (typeof hp[id] === 'number') rt.hp = hp[id]!;
    }
  }

  setSpeed(speed: number): void {
    this.speed = speed;
  }

  setAction(rt: FighterRuntime, action: AnimAction): void {
    rt.action = action;
  }

  private startTravel(
    rt: FighterRuntime,
    kind: TravelKind,
    to: { x: number; z: number },
    duration: number,
    hop: number,
    delay = 0,
  ): void {
    const from = { ...rt.pos };
    rt.travel = {
      kind,
      from,
      to: { ...to },
      start: this.time + delay,
      duration,
      hop,
    };
    const dx = to.x - from.x;
    const dz = to.z - from.z;
    if (Math.hypot(dx, dz) > 0.05) rt.targetYaw = Math.atan2(dx, dz);
  }

  /* ---------------- Ablauf-Steuerung (vom Timeline-Player) ---------------- */

  /** Einzug: Figuren laufen nacheinander von hinten in den Ring. */
  playIntro(order: string[]): void {
    this.order.forEach((id) => {
      const rt = this.fighters.get(id);
      if (!rt) return;
      const delayIdx = Math.max(0, order.indexOf(id));
      const entry = { x: rt.home.x * 1.15 + (delayIdx % 2 === 0 ? -0.5 : 0.5), z: -5.6 };
      rt.pos = { ...entry };
      rt.travel = null;
      rt.pendingHit = null;
      rt.ragdoll = null;
      rt.moveStart = null;
      rt.returnStarted = false;
      const delay = 0.15 + delayIdx * 0.34;
      rt.action = { type: 'run', start: this.time, delay };
      rt.travel = {
        kind: 'intro',
        from: { ...entry },
        to: { ...rt.home },
        start: this.time + delay,
        duration: 1.35,
        hop: 0.65,
      };
      const dx = rt.home.x - entry.x;
      const dz = rt.home.z - entry.z;
      rt.targetYaw = Math.atan2(dx, dz);
      rt.yaw = rt.targetYaw;
      rt.ragdollPelvis = [rt.home.x, 0.7, rt.home.z];
    });
    this.camera.mode = 'wide';
    this.camera.shake = 0.1;
    this.ballotRainStart = -1;
    this.confettiStart = -1;
  }

  /** Rundeneinblendung: Kämpfer nehmen ihre Kampfhaltung ein und schauen zur Kamera. */
  playRound(): void {
    for (const rt of this.fighters.values()) {
      if (rt.ragdoll) continue;
      if (rt.travel?.kind === 'approach') continue;
      if (rt.action.type === 'victory' || rt.action.type === 'cheer') continue;
      if (rt.action.type === 'idle' || rt.action.type === 'tie' || rt.action.type === 'getup') {
        rt.targetYaw = rt.homeYaw;
      }
    }
    this.camera.shake = Math.max(this.camera.shake, 0.12);
  }

  startAttack(
    attackerId: string,
    defenderId: string,
    move: ShowdownMove,
    reaction: ShowdownReaction,
    damage: number,
  ): void {
    const atk = this.fighters.get(attackerId);
    const def = this.fighters.get(defenderId);
    if (!atk || !def) return;

    const dx = def.pos.x - atk.pos.x;
    const dz = def.pos.z - atk.pos.z;
    const dist = Math.hypot(dx, dz) || 0.001;
    const dir = { x: dx / dist, z: dz / dist };
    const standDist = 1.28;
    const target = clampToRing(def.pos.x - dir.x * standDist, def.pos.z - dir.z * standDist, 0.9);
    const travelDist = Math.max(0, Math.hypot(target.x - atk.pos.x, target.z - atk.pos.z));
    const travel = Math.min(0.62, Math.max(0.18, travelDist / 5.8));

    atk.moveStart = null;
    atk.returnStarted = false;
    atk.travel = null;
    atk.action = { type: 'run', start: this.time };
    this.startTravel(atk, 'approach', target, travel, travelDist > 1.2 ? 0.16 : 0.0);
    atk.targetYaw = Math.atan2(dir.x, dir.z);
    atk.pendingHit = {
      defenderId,
      move,
      reaction,
      damage,
      hitAt: this.time + travel + CLIPS[move].hit,
      dir,
      fired: false,
    };

    if (!def.ragdoll) {
      def.action = { type: 'guard', start: this.time };
      def.targetYaw = Math.atan2(-dir.x, -dir.z);
      def.travel = null;
      def.pendingHit = null;
    }

    const clip = CLIPS[move];
    this.camera.mode = 'attack';
    this.camera.focus = {
      x: (target.x + def.pos.x) / 2,
      y: 1.3,
      z: (target.z + def.pos.z) / 2,
    };
    this.camera.returnAt = this.time + travel + clip.duration + 0.35;
  }

  triggerTie(fighterIds: string[]): void {
    for (const id of fighterIds) {
      const rt = this.fighters.get(id);
      if (!rt || rt.ragdoll) continue;
      rt.action = { type: 'tie', start: this.time };
      if (fighterIds.length === 2) {
        const otherId = fighterIds.find((x) => x !== id);
        const other = otherId ? this.fighters.get(otherId) : undefined;
        rt.targetYaw = other
          ? Math.atan2(other.pos.x - rt.pos.x, other.pos.z - rt.pos.z)
          : rt.homeYaw;
      } else {
        rt.targetYaw = rt.homeYaw;
      }
    }
    this.camera.mode = 'attack';
    this.camera.focus = { x: 0, y: 1.05, z: 0 };
    this.camera.returnAt = this.time + 1.15;
  }

  triggerFinale(): void {
    for (const rt of this.fighters.values()) {
      if (rt.ragdoll) continue;
      if (rt.action.type !== 'victory' && rt.action.type !== 'cheer') {
        rt.action = { type: 'idle', start: this.time };
      }
      rt.targetYaw = rt.homeYaw;
    }
    this.camera.mode = 'wide';
    this.camera.shake = Math.max(this.camera.shake, 0.2);
  }

  triggerKo(fighterId: string, koStyle: ShowdownKoStyle): void {
    const rt = this.fighters.get(fighterId);
    if (!rt) return;
    const len = Math.hypot(rt.pos.x, rt.pos.z);
    const radial =
      len > 0.25 ? { x: rt.pos.x / len, z: rt.pos.z / len } : { x: 0, z: 1 };
    const dir = rt.lastHitDir ?? radial;
    this.spawnRagdoll(rt, dir, koStyle);
    this.ballotRainStart = this.ballotRainStart < 0 ? this.time : this.ballotRainStart;
    // Totale bleibt, damit der fliegende Ragdoll und der Wahlzettel-Regen im Bild sind;
    // den Close-up gibt es bei den Treffern der Rundenkämpfe.
    this.camera.mode = 'wide';
    this.camera.shake = 0.55;
    this.onImpact?.({
      kind: 'ko',
      attackerId: fighterId,
      defenderId: fighterId,
      koStyle,
      position: { x: rt.pos.x, y: 1.3, z: rt.pos.z },
    });
  }

  triggerVictory(winnerIds: string[]): void {
    let cx = 0;
    let cz = 0;
    let count = 0;
    for (const rt of this.fighters.values()) {
      if (rt.ragdoll) continue;
      if (winnerIds.includes(rt.data.partyId)) {
        rt.action = { type: 'victory', start: this.time };
        rt.targetYaw = cameraFacingYaw(rt.pos.x, rt.pos.z);
        rt.travel = null;
        rt.pendingHit = null;
        cx += rt.pos.x;
        cz += rt.pos.z;
        count++;
      } else if (rt.action.type !== 'victory') {
        rt.action = { type: 'cheer', start: this.time };
        rt.targetYaw = cameraFacingYaw(rt.pos.x, rt.pos.z);
      }
    }
    this.camera.mode = 'orbit';
    this.camera.orbitCenter = count > 0 ? { x: cx / count, z: cz / count } : { x: 0, z: 0 };
    this.camera.orbitStart = this.time;
    this.camera.shake = Math.max(this.camera.shake, 0.15);
    this.confettiStart = this.time;
    if (this.ballotRainStart < 0) this.ballotRainStart = this.time;
  }

  triggerEnding(): void {
    // Ausklang: Sieger jubeln weiter; Kamera bleibt beim Orbit.
  }

  /* ---------------- Ragdoll ---------------- */

  private spawnRagdoll(
    rt: FighterRuntime,
    dir: { x: number; z: number },
    style: ShowdownKoStyle | 'knockdown',
  ): void {
    const token = ++this.ragdollToken;
    const seed = hashString(`${this.seed}:${rt.data.partyId}:${token}`);
    const rnd = seededRandom(seed);
    const jitter = (rnd() - 0.5) * 0.6;
    const ang = Math.atan2(dir.z, dir.x) + jitter;
    const dx = Math.cos(ang);
    const dz = Math.sin(ang);
    let speed: number;
    let up: number;
    if (style === 'knockdown') {
      speed = 3.2;
      up = 2.6;
    } else if (style === 'ko_launch') {
      speed = 5.8;
      up = 5.4;
    } else {
      speed = 0.9;
      up = 0.5;
    }
    rt.ragdoll = {
      token,
      x: rt.pos.x,
      z: rt.pos.z,
      yaw: rt.yaw,
      vx: dx * speed,
      vy: up,
      vz: dz * speed,
      style,
      getUpAt: style === 'knockdown' ? this.time + 1.5 : null,
      seed,
      scale: rt.data.appearance.height * MODEL_SCALE,
    };
    rt.ragdollPelvis = [rt.pos.x, 0.7 * rt.data.appearance.height * MODEL_SCALE, rt.pos.z];
    rt.action = { type: 'down', start: this.time };
    rt.travel = null;
    rt.pendingHit = null;
    rt.moveStart = null;
    rt.returnStarted = false;
    this.notifyRagdolls();
  }

  reportRagdollPelvis(fighterId: string, x: number, y: number, z: number): void {
    const rt = this.fighters.get(fighterId);
    if (rt && rt.ragdoll) rt.ragdollPelvis = [x, y, z];
  }

  /* ---------------- Frame-Update ---------------- */

  advance(deltaReal: number): void {
    const delta = Math.min(Math.max(deltaReal, 0), 0.12);
    this.camera.shake = Math.max(0, this.camera.shake - delta * 2.4);
    if (this.hitStop > 0) {
      this.hitStop = Math.max(0, this.hitStop - delta);
      return;
    }
    const dt = delta * this.speed;
    if (dt <= 0) return;
    this.time += dt;

    for (const rt of this.fighters.values()) {
      // 1) Bewegungspfade
      if (rt.travel) {
        const tr = rt.travel;
        if (this.time >= tr.start) {
          const u = Math.min(1, (this.time - tr.start) / tr.duration);
          const e = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
          rt.pos.x = tr.from.x + (tr.to.x - tr.from.x) * e;
          rt.pos.z = tr.from.z + (tr.to.z - tr.from.z) * e;
          if (tr.kind === 'intro') {
            rt.yHop = Math.sin(Math.PI * u) * tr.hop;
          } else if (tr.kind === 'approach') {
            rt.yHop = Math.sin(Math.PI * u) * tr.hop;
          } else if (tr.kind === 'knock') {
            rt.yHop = Math.sin(Math.PI * u) * tr.hop;
          } else {
            rt.yHop = 0;
          }
          if (u >= 1) this.completeTravel(rt, tr);
        }
      } else if (rt.action.type !== 'down') {
        rt.yHop = 0;
      }

      // 2) Blickrichtung weich nachführen
      const diff = wrapAngle(rt.targetYaw - rt.yaw);
      rt.yaw += diff * Math.min(1, dt * 10);

      // 3) Treffer auslösen
      if (rt.pendingHit && !rt.pendingHit.fired && this.time >= rt.pendingHit.hitAt) {
        this.fireHit(rt);
      }

      // 4) Rückkehr nach Angriff
      if (
        rt.action.type === 'move' &&
        rt.pendingHit?.fired &&
        rt.moveStart != null &&
        !rt.travel &&
        !rt.returnStarted
      ) {
        const clip = CLIPS[rt.pendingHit.move];
        if (this.time >= rt.moveStart + clip.duration + 0.18) {
          rt.returnStarted = true;
          rt.action = { type: 'run', start: this.time };
          this.startTravel(rt, 'return', rt.home, 0.42, 0.08);
        }
      }

      // 5) Aktionsenden
      if (rt.action.type === 'hit') {
        const dur =
          rt.action.reaction === 'knockback'
            ? REACTION_DURATION.knockback
            : REACTION_DURATION.stagger;
        if (this.time >= rt.action.start + dur) {
          rt.action = { type: 'idle', start: this.time };
          rt.targetYaw = rt.homeYaw;
        }
      } else if (rt.action.type === 'tie') {
        if (this.time >= rt.action.start + TIE_DURATION) {
          rt.action = { type: 'idle', start: this.time };
          rt.targetYaw = rt.homeYaw;
        }
      } else if (rt.action.type === 'getup') {
        if (this.time >= rt.action.start + GETUP_DURATION) {
          rt.action = { type: 'idle', start: this.time };
          rt.targetYaw = rt.homeYaw;
        }
      }

      // 6) Knockdown: nach ~1,5 s wieder aufstehen
      if (rt.ragdoll && rt.ragdoll.getUpAt !== null && this.time >= rt.ragdoll.getUpAt) {
        const [px, , pz] = rt.ragdollPelvis;
        const clamped = clampToRing(px, pz, 1.0);
        rt.pos = clamped;
        rt.yHop = 0;
        rt.ragdoll = null;
        rt.action = { type: 'getup', start: this.time };
        rt.targetYaw = cameraFacingYaw(rt.pos.x, rt.pos.z);
        rt.yaw = rt.targetYaw;
        rt.travel = null;
        rt.pendingHit = null;
        rt.moveStart = null;
        rt.returnStarted = false;
        this.notifyRagdolls();
      }
    }

    // Kamera-Korrektur nach Angriff/K.O.
    if (this.camera.mode === 'attack' && this.time >= this.camera.returnAt) {
      this.camera.mode = 'wide';
    }

    // Sieger blicken bei der Orbit-Kamera immer zur Kamera (Siegerpose bleibt lesbar).
    if (this.camera.mode === 'orbit') {
      const angle = (this.time - this.camera.orbitStart) * 0.55 + 0.6;
      const cx = this.camera.orbitCenter.x + Math.sin(angle) * 5.7;
      const cz = this.camera.orbitCenter.z + Math.cos(angle) * 5.7;
      for (const rt of this.fighters.values()) {
        if (rt.action.type === 'victory' && !rt.ragdoll) {
          rt.targetYaw = Math.atan2(cx - rt.pos.x, cz - rt.pos.z);
        }
      }
    }
  }

  private completeTravel(rt: FighterRuntime, tr: Travel): void {
    rt.travel = null;
    rt.yHop = 0;
    rt.pos = { ...tr.to };
    if (tr.kind === 'intro') {
      rt.action = { type: 'idle', start: this.time };
      rt.targetYaw = rt.homeYaw;
    } else if (tr.kind === 'return') {
      rt.action = { type: 'idle', start: this.time };
      rt.targetYaw = rt.homeYaw;
    } else if (tr.kind === 'approach') {
      const pending = rt.pendingHit;
      if (pending) {
        rt.action = { type: 'move', start: this.time, move: pending.move };
        rt.moveStart = this.time;
        rt.targetYaw = Math.atan2(pending.dir.x, pending.dir.z);
      } else {
        rt.action = { type: 'idle', start: this.time };
      }
    }
    // 'knock': nur Positionsverschiebung, Aktion bleibt Treffer-Reaktion
  }

  private fireHit(atk: FighterRuntime): void {
    const pending = atk.pendingHit;
    if (!pending || pending.fired) return;
    pending.fired = true;
    const def = this.fighters.get(pending.defenderId);
    if (!def) return;

    const dir = pending.dir;
    const hitPos = {
      x: (atk.pos.x + def.pos.x) / 2,
      y: 1.3 * atk.data.appearance.height,
      z: (atk.pos.z + def.pos.z) / 2,
    };

    this.hitStop = 0.055;
    this.camera.shake = 0.42;

    if (!def.ragdoll) {
      def.lastHitDir = { x: dir.x, z: dir.z };
      if (pending.reaction === 'knockdown') {
        this.spawnRagdoll(def, dir, 'knockdown');
        this.camera.mode = 'attack';
        this.camera.focus = { x: def.pos.x, y: 1.25, z: def.pos.z };
        this.camera.returnAt = this.time + 1.45;
      } else if (pending.reaction === 'knockback') {
        def.action = { type: 'hit', start: this.time, reaction: 'knockback' };
        const to = clampToRing(def.pos.x + dir.x * 0.85, def.pos.z + dir.z * 0.85, 0.8);
        this.startTravel(def, 'knock', to, 0.34, 0.12);
      } else {
        def.action = { type: 'hit', start: this.time, reaction: 'stagger' };
        const to = clampToRing(def.pos.x + dir.x * 0.28, def.pos.z + dir.z * 0.28, 0.8);
        this.startTravel(def, 'knock', to, 0.24, 0.05);
      }
    }

    this.onImpact?.({
      kind: 'hit',
      attackerId: atk.data.partyId,
      defenderId: def.data.partyId,
      move: pending.move,
      reaction: pending.reaction,
      damage: pending.damage,
      position: hitPos,
    });
  }
}
