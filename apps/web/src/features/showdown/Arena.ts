/**
 * PixiJS-v8-Arena für den Showdown.
 *
 * Eigene, prozedural gezeichnete Retro-Arcade-Grafik (keine Fotos, keine fremden
 * Marken/Figuren): Boxring im stilisierten Plenarsaal, stilisierte Figuren in
 * Parteifarbe (im Modus „Nur Logos“ abstrakte Figuren mit Parteikürzel), Lebensbalken
 * oben, Wahlzettel-Partikel, Kamera-Shake und Sprechblasen für Kampfsprüche.
 *
 * Die Klasse kapselt Aufbau, Animation (Ticker) und sauberes Aufräumen. Die
 * Abspielsteuerung (Timing, Kommentator, Ton) liegt im React-Wrapper.
 */
import { Application, Container, Graphics, Text, type Ticker } from 'pixi.js';
import type { ShowdownMove } from '@wk/game-logic';

export interface ResolvedFighter {
  partyId: string;
  name: string;
  short: string;
  partyName: string;
  /** Parteifarbe als #RRGGBB */
  color: string;
  /** Kontrastfarbe als #RRGGBB */
  textColor: string;
  catchphrases: string[];
  /** true = abstrakte Figur nur mit Parteikürzel */
  logoOnly: boolean;
}

export interface ArenaRoundInfo {
  round: number;
  topicTitle: string;
  topicValues: Record<string, number | null>;
  overall: Record<string, number | null>;
}

export interface ArenaController {
  setHp(hp: Record<string, number>): void;
  playRound(info: ArenaRoundInfo): void;
  attack(
    attackerId: string,
    defenderId: string,
    damage: number,
    hpAfter: Record<string, number>,
    move?: ShowdownMove,
  ): void;
  tie(fighterIds: string[], text: string): void;
  finale(hp: Record<string, number>): void;
  ko(fighterId: string, hpAfter: Record<string, number>): void;
  victory(winnerIds: string[]): void;
  destroy(): void;
}

const W = 1280;
const H = 720;
const FLOOR_Y = 566;

const ARCADE_FONT = '"Press Start 2P", ui-monospace, monospace';
const SANS_FONT = 'Inter, system-ui, -apple-system, "Segoe UI", sans-serif';

function hexToNum(hex: string, fallback: number): number {
  const m = /^#([0-9a-fA-F]{6})$/.exec(hex.trim());
  return m ? parseInt(m[1] as string, 16) : fallback;
}

function clamp255(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

function shade(color: number, factor: number): number {
  const r = clamp255(((color >> 16) & 0xff) * factor);
  const g = clamp255(((color >> 8) & 0xff) * factor);
  const b = clamp255((color & 0xff) * factor);
  return (r << 16) | (g << 8) | b;
}

function rand(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

type ArenaAttackStyle = 'punch' | 'kick' | 'spin' | 'slam' | 'flip';

/** 2D-Fallback: neue 3D-Moves auf vorhandene Pixi-Animationen abbilden. */
const MOVE_FALLBACK_STYLE: Record<ShowdownMove, ArenaAttackStyle> = {
  jab: 'punch',
  hook: 'punch',
  uppercut: 'punch',
  kick: 'kick',
  spin_kick: 'spin',
  body_slam: 'slam',
  roundhouse: 'spin',
  backflip_kick: 'flip',
  flying_knee: 'flip',
  spinning_backfist: 'spin',
  dropkick: 'slam',
  superman_punch: 'flip',
  suplex: 'slam',
};

interface FighterView {
  data: ResolvedFighter;
  colorNum: number;
  index: number;
  container: Container;
  figure: Container;
  gloveL: Container;
  gloveR: Container;
  gloveBaseX: number;
  gloveBaseY: number;
  baseX: number;
  baseY: number;
  targetHp: number;
  shownHp: number;
  ko: boolean;
  koT: number;
  koDir: number;
  victory: boolean;
  victoryT: number;
  attack: {
    targetX: number;
    targetY: number;
    t: number;
    side: 'L' | 'R';
    style: ArenaAttackStyle;
  } | null;
  wobbleT: number;
  hudG: Graphics;
  hudLabel: Text;
  hudX: number;
  hudW: number;
  hudValue: number;
}

interface Particle {
  view: Container;
  vx: number;
  vy: number;
  vr: number;
  gravity: number;
  life: number;
  maxLife: number;
}

interface Floater {
  view: Text;
  vy: number;
  life: number;
  maxLife: number;
}

interface Bubble {
  id: string;
  container: Container;
  vy: number;
  life: number;
  maxLife: number;
}

function buildFighterVisual(
  data: ResolvedFighter,
  colorNum: number,
  textColorNum: number,
  index: number,
): {
  container: Container;
  figure: Container;
  gloveL: Container;
  gloveR: Container;
  gloveBaseX: number;
  gloveBaseY: number;
} {
  const container = new Container();
  container.eventMode = 'none';
  const shadow = new Graphics().ellipse(0, 4, 50, 13).fill({ color: 0x000000, alpha: 0.38 });
  const figure = new Container();
  container.addChild(shadow, figure);

  const outline = 0x08101f;
  const dark = shade(colorNum, 0.45);
  const darker = shade(colorNum, 0.3);
  const light = shade(colorNum, 1.3);

  if (data.logoOnly) {
    const body = new Graphics();
    body.ellipse(-24, -6, 22, 10).fill(darker);
    body.ellipse(24, -6, 22, 10).fill(darker);
    body.roundRect(-54, -182, 108, 160, 28).fill(colorNum).stroke({ color: outline, width: 5 });
    body
      .roundRect(-42, -168, 84, 132, 20)
      .fill(shade(colorNum, 0.78))
      .stroke({ color: light, width: 2, alpha: 0.7 });
    body.roundRect(-30, -160, 60, 10, 5).fill({ color: 0xf5c542, alpha: 0.9 });
    figure.addChild(body);

    const shortLabel = new Text({
      text: data.short,
      style: {
        fontFamily: ARCADE_FONT,
        fontSize: data.short.length <= 2 ? 30 : data.short.length === 3 ? 24 : 18,
        fill: textColorNum,
        stroke: { color: outline, width: 4 },
        align: 'center',
      },
    });
    shortLabel.anchor.set(0.5);
    shortLabel.y = -94;
    if (shortLabel.width > 74) shortLabel.scale.set(74 / shortLabel.width);
    figure.addChild(shortLabel);
  } else {
    const body = new Graphics();
    // Beine + Schuhe
    body.roundRect(-26, -58, 18, 56, 8).fill(dark);
    body.roundRect(8, -58, 18, 56, 8).fill(dark);
    body.ellipse(-17, -4, 16, 9).fill(outline);
    body.ellipse(17, -4, 16, 9).fill(outline);
    // Arme (hinter dem Torso)
    body.roundRect(-58, -136, 20, 50, 10).fill(dark);
    body.roundRect(38, -136, 20, 50, 10).fill(dark);
    // Torso in Parteifarbe
    body.roundRect(-42, -148, 84, 102, 25).fill(colorNum).stroke({ color: outline, width: 5 });
    // Hemd + Krawatte
    body.poly([-17, -146, 17, -146, 0, -110]).fill(0xf3f5fa);
    body
      .poly([-5, -142, 5, -142, 7, -120, 0, -110, -7, -120])
      .fill(0xf5c542)
      .stroke({ color: outline, width: 2 });
    // Hals
    body.roundRect(-9, -160, 18, 18, 6).fill(0xe5b795);
    // Kopf (neutrale, stilisierte Figur – kein Porträt)
    body.circle(0, -182, 31).fill(0xf0c9a6).stroke({ color: outline, width: 4 });
    const hairColors = [0x2b2b33, 0x4a3024, 0x1f2937, 0x6b7280];
    body.ellipse(0, -203, 29, 13).fill(hairColors[index % hairColors.length] as number);
    body.circle(-10, -182, 3.2).fill(0x101827);
    body.circle(10, -182, 3.2).fill(0x101827);
    body
      .moveTo(-7, -168)
      .quadraticCurveTo(0, -162, 7, -168)
      .stroke({ color: 0x7a3b2e, width: 2.5 });
    figure.addChild(body);
  }

  // Boxhandschuhe in Parteifarbe (für alle gleich)
  const gloveBaseX = data.logoOnly ? 76 : 63;
  const gloveBaseY = data.logoOnly ? -98 : -104;
  const makeGlove = (side: -1 | 1): Container => {
    const g = new Container();
    const gfx = new Graphics();
    gfx.roundRect(-11, 12, 22, 14, 5).fill(dark).stroke({ color: outline, width: 3 });
    gfx.circle(0, 0, 22).fill(colorNum).stroke({ color: outline, width: 4 });
    gfx.circle(side * 9, -4, 9).fill(light);
    g.addChild(gfx);
    return g;
  };
  const gloveL = makeGlove(-1);
  const gloveR = makeGlove(1);
  gloveL.position.set(-gloveBaseX, gloveBaseY);
  gloveR.position.set(gloveBaseX, gloveBaseY);
  figure.addChild(gloveL, gloveR);

  // Parteikürzel-Badge + Name über der Figur
  const badge = new Container();
  const shortText = new Text({
    text: data.short,
    style: { fontFamily: ARCADE_FONT, fontSize: 11, fill: textColorNum },
  });
  shortText.anchor.set(0.5);
  const bw = Math.max(36, shortText.width + 18);
  const badgeBg = new Graphics()
    .roundRect(-bw / 2, -12, bw, 24, 8)
    .fill(colorNum)
    .stroke({ color: outline, width: 3 });
  badge.addChild(badgeBg, shortText);
  badge.y = -256;
  figure.addChild(badge);

  const nameText = new Text({
    text: data.name,
    style: {
      fontFamily: SANS_FONT,
      fontSize: 19,
      fontWeight: '800',
      fill: 0xffffff,
      stroke: { color: outline, width: 5 },
      align: 'center',
      wordWrap: true,
      wordWrapWidth: 220,
    },
  });
  nameText.anchor.set(0.5, 1);
  nameText.y = -218;
  figure.addChild(nameText);

  return { container, figure, gloveL, gloveR, gloveBaseX, gloveBaseY };
}

function makeBallot(colorNum: number): Container {
  const c = new Container();
  const g = new Graphics();
  g.roundRect(-7, -9, 14, 18, 2).fill(0xf7f9ff).stroke({ color: 0x0b1020, width: 1.5 });
  g.moveTo(-4, -2).lineTo(-1, 1).lineTo(4, -5).stroke({ color: colorNum, width: 2 });
  g.moveTo(-4, 5).lineTo(4, 5).stroke({ color: 0x5b6b88, width: 1.5 });
  c.addChild(g);
  return c;
}

function fighterPositions(
  count: number,
): Array<{ x: number; y: number }> {
  if (count <= 0) return [];
  if (count === 1) return [{ x: W / 2, y: FLOOR_Y }];
  if (count === 2) {
    return [
      { x: 350, y: FLOOR_Y },
      { x: 930, y: FLOOR_Y },
    ];
  }
  const left = 150;
  const right = W - 150;
  const mid = (count - 1) / 2;
  return Array.from({ length: count }, (_, i) => {
    const t = i / (count - 1);
    const arc = Math.pow((i - mid) / Math.max(1, mid), 2);
    return { x: left + (right - left) * t, y: FLOOR_Y + 10 - arc * 34 };
  });
}

function fighterScaleFor(count: number): number {
  if (count <= 2) return 1.12;
  if (count === 3) return 1.02;
  if (count === 4) return 0.98;
  if (count === 5) return 0.92;
  return 0.8;
}

export async function createArena(
  container: HTMLElement,
  fighters: ResolvedFighter[],
): Promise<ArenaController> {
  const app = new Application();
  const startW = Math.max(320, container.clientWidth || W);
  const startH = Math.max(180, container.clientHeight || Math.round((startW * 9) / 16));
  await app.init({
    width: startW,
    height: startH,
    background: 0x0a1022,
    antialias: false,
    autoDensity: true,
    resolution: Math.min(2, typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1),
  });

  const canvas = app.canvas;
  canvas.style.display = 'block';
  container.appendChild(canvas);

  let destroyed = false;
  const stage = app.stage;

  const world = new Container();
  const backLayer = new Container();
  const fighterLayer = new Container();
  const frontLayer = new Container();
  const fxLayer = new Container();
  const hudLayer = new Container();
  world.addChild(backLayer, fighterLayer, frontLayer, fxLayer);
  stage.addChild(world, hudLayer);

  /* ----------------------------- Hintergrund: Plenarsaal ----------------------------- */

  const bg = new Graphics();
  bg.rect(0, 0, W, H).fill(0x0a1022);
  bg.rect(0, 0, W, 360).fill(0x0e1730);
  bg.ellipse(W / 2, 10, 430, 220).fill({ color: 0xf5c542, alpha: 0.05 });
  bg.ellipse(W / 2, 40, 290, 150).fill({ color: 0x5cc8ff, alpha: 0.04 });
  // Kuppelbögen / Lichtlinien
  bg.arc(W / 2, 560, 520, Math.PI * 1.06, Math.PI * 1.94).stroke({
    color: 0xf5c542,
    width: 2,
    alpha: 0.16,
  });
  bg.arc(W / 2, 560, 486, Math.PI * 1.08, Math.PI * 1.92).stroke({
    color: 0x5cc8ff,
    width: 2,
    alpha: 0.1,
  });

  // Halbkreisförmige Sitzreihen (Plenarsaal)
  const cx = W / 2;
  const cy = 560;
  for (let row = 0; row < 4; row++) {
    const radius = 300 + row * 48;
    const seats = 15 + row * 5;
    const start = Math.PI + 0.16;
    const end = Math.PI * 2 - 0.16;
    for (let s = 0; s < seats; s++) {
      const a = start + ((end - start) * s) / Math.max(1, seats - 1);
      const x = cx + Math.cos(a) * radius;
      const y = cy + Math.sin(a) * radius * 0.62;
      if (y < 78 || y > 470) continue;
      bg.roundRect(x - 10, y - 8, 20, 16, 4).fill(0x17284d).stroke({ color: 0x2a4474, width: 1.5 });
      bg.circle(x, y - 11, 2.4).fill(row % 2 === 0 ? 0xf5c542 : 0x5cc8ff);
    }
  }

  // Boxring
  bg.ellipse(W / 2, 512, 600, 155).fill({ color: 0x050912, alpha: 0.55 });
  bg.ellipse(W / 2, 595, 575, 118).fill(0x1b2a4d).stroke({ color: 0xf5c542, width: 6 });
  bg.ellipse(W / 2, 590, 535, 95).fill(0x223761).stroke({ color: 0x5cc8ff, width: 2, alpha: 0.55 });
  bg.ellipse(W / 2, 590, 185, 38).stroke({ color: 0xf5c542, width: 3, alpha: 0.45 });
  bg.ellipse(W / 2, 590, 175, 32).fill({ color: 0xf5c542, alpha: 0.04 });

  // Ringpfosten + hintere Seile
  for (const px of [100, W - 100]) {
    bg.roundRect(px - 9, 408, 18, 244, 6).fill(0x1a2a4f).stroke({ color: 0xf5c542, width: 3 });
    bg.circle(px, 408, 12).fill(0xf5c542).stroke({ color: 0x08101f, width: 3 });
  }
  for (let i = 0; i < 3; i++) {
    const ry = 452 + i * 24;
    bg.moveTo(112, ry)
      .lineTo(W - 112, ry)
      .stroke({ color: i === 1 ? 0x5cc8ff : 0xdfe7f5, width: 4, alpha: 0.55 });
  }
  backLayer.addChild(bg);

  // Ring-Glühen (Themenwechsel)
  const glowG = new Graphics().ellipse(W / 2, 594, 566, 109).stroke({ color: 0xf5c542, width: 10 });
  glowG.alpha = 0;
  backLayer.addChild(glowG);

  /* ----------------------------- Figuren ----------------------------- */

  const views = new Map<string, FighterView>();
  const positions = fighterPositions(fighters.length);
  const fscale = fighterScaleFor(fighters.length);
  const hudPanelGap = 14;
  const hudTotal = W - 80;
  const hudPanelW = fighters.length
    ? (hudTotal - hudPanelGap * (fighters.length - 1)) / fighters.length
    : hudTotal;

  // HUD-Hintergrund
  hudLayer.addChild(new Graphics().rect(0, 0, W, 76).fill({ color: 0x08101f, alpha: 0.62 }));

  fighters.forEach((data, index) => {
    const colorNum = hexToNum(data.color, 0xf5c542);
    const textColorNum = hexToNum(data.textColor, 0xffffff);
    const pos = positions[index] ?? { x: W / 2, y: FLOOR_Y };
    const visual = buildFighterVisual(data, colorNum, textColorNum, index);
    visual.container.position.set(pos.x, pos.y);
    visual.container.scale.set(fscale);
    fighterLayer.addChild(visual.container);

    const hudX = 40 + index * (hudPanelW + hudPanelGap);
    const hudG = new Graphics();
    const hudLabel = new Text({
      text: '',
      style: {
        fontFamily: ARCADE_FONT,
        fontSize: fighters.length > 6 ? 8 : 10,
        fill: 0xffffff,
        stroke: { color: 0x08101f, width: 3 },
        align: 'center',
      },
    });
    hudLabel.anchor.set(0.5, 0.5);
    hudLabel.x = hudX + hudPanelW / 2;
    hudLabel.y = 26;
    hudLayer.addChild(hudG, hudLabel);

    const view: FighterView = {
      data,
      colorNum,
      index,
      container: visual.container,
      figure: visual.figure,
      gloveL: visual.gloveL,
      gloveR: visual.gloveR,
      gloveBaseX: visual.gloveBaseX,
      gloveBaseY: visual.gloveBaseY,
      baseX: pos.x,
      baseY: pos.y,
      targetHp: 100,
      shownHp: 100,
      ko: false,
      koT: 0,
      koDir: -1,
      victory: false,
      victoryT: 0,
      attack: null,
      wobbleT: 0,
      hudG,
      hudLabel,
      hudX,
      hudW: hudPanelW,
      hudValue: Number.NaN,
    };
    views.set(data.partyId, view);
    drawHud(view);
  });

  function drawHud(v: FighterView): void {
    const g = v.hudG;
    const x = v.hudX;
    const w = v.hudW;
    const y = 42;
    const h = 18;
    g.clear();
    g.roundRect(x, y, w, h, 8)
      .fill({ color: 0x0b1226, alpha: 0.92 })
      .stroke({ color: 0x31466e, width: 2 });
    const pct = Math.max(0, Math.min(100, v.shownHp)) / 100;
    if (pct > 0.01) {
      const fw = Math.max(4, (w - 4) * pct);
      g.roundRect(x + 2, y + 2, fw, h - 4, 6).fill(v.colorNum);
      g.roundRect(x + 5, y + 4, Math.max(0, fw - 7), 4, 2).fill({ color: 0xffffff, alpha: 0.25 });
    }
    v.hudValue = Math.round(v.shownHp);
    v.hudLabel.text = `${v.data.short} ${v.hudValue}%`;
  }

  // Vordere Ringseile (im Vordergrund, unter den Partikeln)
  const front = new Graphics();
  for (let i = 0; i < 3; i++) {
    const ry = 612 + i * 21;
    front
      .moveTo(108, ry)
      .quadraticCurveTo(W / 2, ry + 26, W - 108, ry)
      .stroke({ color: i === 1 ? 0x5cc8ff : 0xf5c542, width: 4, alpha: 0.6 });
  }
  frontLayer.addChild(front);

  /* ----------------------------- Partikel / Texte ----------------------------- */

  const particles: Particle[] = [];
  const floaters: Floater[] = [];
  const bubbles: Bubble[] = [];
  const bubbleByFighter = new Map<string, Bubble>();

  const palette = () => {
    const list = fighters.map((f) => hexToNum(f.color, 0xf5c542));
    list.push(0xf5c542);
    return list;
  };

  function addParticle(view: Container, vx: number, vy: number, gravity: number, life: number): void {
    fxLayer.addChild(view);
    particles.push({ view, vx, vy, vr: rand(-7, 7), gravity, life, maxLife: life });
  }

  function spawnHitBurst(x: number, y: number, colors: number[], count: number): void {
    for (let i = 0; i < count; i++) {
      const c = makeBallot(colors[i % colors.length] ?? 0xf5c542);
      c.position.set(x + rand(-14, 14), y + rand(-18, 18));
      c.rotation = rand(-0.8, 0.8);
      c.scale.set(rand(0.8, 1.25));
      addParticle(c, rand(-230, 230), rand(-340, -70), 720, rand(0.7, 1.2));
    }
  }

  function spawnBallotRain(count: number): void {
    const colors = palette();
    for (let i = 0; i < count; i++) {
      const c = makeBallot(colors[Math.floor(Math.random() * colors.length)] ?? 0xf5c542);
      c.position.set(rand(18, W - 18), rand(-240, -20));
      c.rotation = rand(-1, 1);
      c.scale.set(rand(0.9, 1.5));
      addParticle(c, rand(-55, 55), rand(150, 330), 95, rand(1.9, 3.1));
    }
  }

  function spawnFloatingText(
    text: string,
    x: number,
    y: number,
    color: number,
    fontSize: number,
  ): void {
    const t = new Text({
      text,
      style: {
        fontFamily: ARCADE_FONT,
        fontSize,
        fill: color,
        stroke: { color: 0x08101f, width: 5 },
        align: 'center',
      },
    });
    t.anchor.set(0.5);
    t.position.set(x, y);
    fxLayer.addChild(t);
    floaters.push({ view: t, vy: -78, life: 1.1, maxLife: 1.1 });
  }

  function removeBubble(b: Bubble): void {
    const idx = bubbles.indexOf(b);
    if (idx >= 0) bubbles.splice(idx, 1);
    if (bubbleByFighter.get(b.id) === b) bubbleByFighter.delete(b.id);
    b.container.destroy({ children: true });
  }

  function showBubble(v: FighterView, text: string): void {
    const existing = bubbleByFighter.get(v.data.partyId);
    if (existing) removeBubble(existing);
    const t = new Text({
      text,
      style: {
        fontFamily: SANS_FONT,
        fontSize: 18,
        fontWeight: '700',
        fill: 0x1a1405,
        align: 'center',
        wordWrap: true,
        wordWrapWidth: 230,
        lineHeight: 22,
      },
    });
    t.anchor.set(0.5);
    const w = Math.min(270, t.width + 30);
    const h = t.height + 22;
    const bg = new Graphics();
    bg.roundRect(-w / 2, -h / 2, w, h, 14).fill(0xf5c542).stroke({ color: 0x1a1405, width: 3 });
    bg.poly([-10, h / 2 - 2, 10, h / 2 - 2, 0, h / 2 + 12]).fill(0xf5c542).stroke({
      color: 0x1a1405,
      width: 3,
    });
    const c = new Container();
    c.addChild(bg, t);
    c.x = Math.max(145, Math.min(W - 145, v.baseX));
    c.y = v.baseY - 330;
    fxLayer.addChild(c);
    const bubble: Bubble = {
      id: v.data.partyId,
      container: c,
      vy: -12,
      life: 1.7,
      maxLife: 1.7,
    };
    bubbles.push(bubble);
    bubbleByFighter.set(v.data.partyId, bubble);
  }

  /* ----------------------------- Kamera / Zustand ----------------------------- */

  let elapsed = 0;
  let shakeTime = 0;
  let shakeDur = 0;
  let shakeStrength = 0;
  let ringFlash = 0;

  function shake(strength: number, duration: number): void {
    shakeStrength = Math.max(shakeStrength, strength);
    shakeDur = Math.max(shakeDur, duration);
    shakeTime = Math.max(shakeTime, duration);
  }

  function flashRing(): void {
    ringFlash = 1;
  }

  function applyHp(hp: Record<string, number>): void {
    for (const [id, value] of Object.entries(hp)) {
      const v = views.get(id);
      if (!v) continue;
      v.targetHp = Math.max(0, Math.min(100, value));
    }
  }

  /* ----------------------------- Ticker ----------------------------- */

  const tick = (ticker: Ticker): void => {
    if (destroyed) return;
    const dt = Math.min(0.05, ticker.deltaMS / 1000);
    elapsed += dt;

    // Lebensbalken
    for (const v of views.values()) {
      if (Math.abs(v.shownHp - v.targetHp) > 0.05) {
        v.shownHp += (v.targetHp - v.shownHp) * Math.min(1, dt * 7);
        if (Math.abs(v.shownHp - v.targetHp) <= 0.05) v.shownHp = v.targetHp;
        drawHud(v);
      } else if (v.shownHp !== v.targetHp) {
        v.shownHp = v.targetHp;
        drawHud(v);
      }
    }

    // Figuren-Animationen
    for (const v of views.values()) {
      let cx = v.baseX;
      let cy = v.baseY;
      let crot = 0;
      let calpha = 1;
      let bob = Math.sin(elapsed * 2.2 + v.index * 1.4) * 3;
      let frot = Math.sin(elapsed * 1.7 + v.index * 1.1) * 0.022;
      let fx = 0;
      let glx = -v.gloveBaseX;
      let grx = v.gloveBaseX;
      let gly = v.gloveBaseY;

      if (v.ko) {
        v.koT += dt;
        const p = Math.min(1, v.koT / 0.55);
        const e = 1 - Math.pow(1 - p, 2);
        crot = v.koDir * (Math.PI / 2.25) * e;
        cy = v.baseY + 12 * e;
        calpha = 1 - 0.22 * e;
        bob = 0;
        frot = 0;
        glx = -v.gloveBaseX * 1.12;
        grx = v.gloveBaseX * 1.12;
        gly = v.gloveBaseY - 10;
      } else if (v.victory) {
        v.victoryT += dt;
        const b = Math.abs(Math.sin(v.victoryT * 5 + v.index * 0.7));
        cy = v.baseY - b * 26;
        frot = Math.sin(v.victoryT * 5 + v.index * 0.7) * 0.07;
        bob = 0;
        glx = -v.gloveBaseX - 10;
        grx = v.gloveBaseX + 10;
        gly = v.gloveBaseY - 55 - b * 18;
      } else if (v.attack) {
        v.attack.t += dt;
        const p = Math.min(1, v.attack.t / 0.38);
        const lunge = Math.sin(p * Math.PI);
        const style = v.attack.style;
        const dx = v.attack.targetX - v.baseX;
        const dy = v.attack.targetY - v.baseY;
        const lungeAmt = style === 'slam' ? 0.42 : style === 'flip' ? 0.36 : 0.3;
        cx = v.baseX + dx * lungeAmt * lunge;
        cy = v.baseY + dy * lungeAmt * lunge - (style === 'flip' ? lunge * 54 : 0);
        if (style === 'kick') {
          if (v.attack.side === 'R') grx += 38 * lunge;
          else glx -= 38 * lunge;
          gly -= 22 * lunge;
        } else if (style === 'spin') {
          frot += lunge * Math.PI * 2 * (v.attack.side === 'R' ? 1 : -1);
          glx -= 16 * lunge;
          grx += 16 * lunge;
        } else if (style === 'slam' || style === 'flip') {
          glx -= 20 * lunge;
          grx += 20 * lunge;
          gly -= 28 * lunge;
        } else {
          if (v.attack.side === 'R') grx += 30 * lunge;
          else glx -= 30 * lunge;
          gly -= 16 * lunge;
        }
        if (p >= 1) {
          v.attack = null;
          cx = v.baseX;
          cy = v.baseY;
        }
      }

      if (v.wobbleT > 0) {
        v.wobbleT = Math.max(0, v.wobbleT - dt);
        const k = v.wobbleT / 0.45;
        frot += Math.sin(v.wobbleT * 55) * 0.2 * k;
        fx = Math.sin(v.wobbleT * 60) * 8 * k;
      }

      v.container.x = cx;
      v.container.y = cy;
      v.container.rotation = crot;
      v.container.alpha = calpha;
      v.figure.y = bob;
      v.figure.rotation = frot;
      v.figure.x = fx;
      v.gloveL.x = glx;
      v.gloveL.y = gly;
      v.gloveR.x = grx;
      v.gloveR.y = gly;
    }

    // Partikel
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i] as Particle;
      p.life -= dt;
      if (p.life <= 0) {
        p.view.destroy({ children: true });
        particles.splice(i, 1);
        continue;
      }
      p.vy += p.gravity * dt;
      p.view.x += p.vx * dt;
      p.view.y += p.vy * dt;
      p.view.rotation += p.vr * dt;
      p.view.alpha = Math.min(1, p.life / 0.45);
    }

    // Schwebende Texte
    for (let i = floaters.length - 1; i >= 0; i--) {
      const f = floaters[i] as Floater;
      f.life -= dt;
      if (f.life <= 0) {
        f.view.destroy();
        floaters.splice(i, 1);
        continue;
      }
      f.view.y += f.vy * dt;
      f.view.alpha = Math.min(1, f.life / 0.35);
    }

    // Sprechblasen
    for (let i = bubbles.length - 1; i >= 0; i--) {
      const b = bubbles[i] as Bubble;
      b.life -= dt;
      if (b.life <= 0) {
        removeBubble(b);
        continue;
      }
      b.container.y += b.vy * dt;
      b.container.alpha = Math.min(1, b.life / 0.35);
    }

    // Ring-Glühen
    if (ringFlash > 0) {
      ringFlash = Math.max(0, ringFlash - dt * 2.4);
      glowG.alpha = ringFlash * 0.9;
    }

    // Kamera-Shake
    if (shakeTime > 0) {
      shakeTime = Math.max(0, shakeTime - dt);
      const k = shakeDur > 0 ? shakeTime / shakeDur : 0;
      world.x = (Math.random() * 2 - 1) * shakeStrength * k;
      world.y = (Math.random() * 2 - 1) * shakeStrength * k * 0.7;
      if (shakeTime === 0) {
        world.x = 0;
        world.y = 0;
        shakeStrength = 0;
      }
    }
  };

  app.ticker.add(tick);

  /* ----------------------------- Resize ----------------------------- */

  function layout(): void {
    if (destroyed) return;
    const cw = Math.max(1, container.clientWidth || startW);
    const ch = Math.max(1, container.clientHeight || startH);
    app.renderer.resize(cw, ch);
    const s = Math.min(cw / W, ch / H);
    stage.scale.set(s);
    stage.position.set((cw - W * s) / 2, (ch - H * s) / 2);
  }
  layout();
  const ro = new ResizeObserver(layout);
  ro.observe(container);

  /* ----------------------------- Controller ----------------------------- */

  return {
    setHp(hp) {
      if (destroyed) return;
      applyHp(hp);
    },

    playRound(info) {
      if (destroyed) return;
      void info;
      flashRing();
      shake(2.5, 0.18);
    },

    attack(attackerId, defenderId, damage, hpAfter, move) {
      if (destroyed) return;
      applyHp(hpAfter);
      const attacker = views.get(attackerId);
      const defender = views.get(defenderId);
      if (!attacker || !defender) return;
      const style: ArenaAttackStyle = move ? (MOVE_FALLBACK_STYLE[move] ?? 'punch') : 'punch';
      if (!attacker.ko && !attacker.victory) {
        attacker.attack = {
          targetX: defender.baseX,
          targetY: defender.baseY,
          t: 0,
          side: defender.baseX >= attacker.baseX ? 'R' : 'L',
          style,
        };
      }
      if (!defender.ko) defender.wobbleT = style === 'slam' ? 0.62 : 0.45;
      const colors = [attacker.colorNum, defender.colorNum, 0xf5c542];
      spawnHitBurst(
        defender.baseX,
        defender.baseY - 115,
        colors,
        style === 'slam' || style === 'spin' ? 13 : 9,
      );
      spawnFloatingText(
        `-${Math.max(1, Math.round(damage))}`,
        defender.baseX,
        defender.baseY - 200,
        0xf5c542,
        26,
      );
      shake(style === 'slam' ? 10 : 7, style === 'slam' ? 0.32 : 0.26);

      const phrases = attacker.data.catchphrases;
      if (phrases.length > 0) {
        const phrase = phrases[Math.floor(Math.random() * phrases.length)] ?? phrases[0];
        if (phrase) showBubble(attacker, phrase);
      }
    },

    tie(fighterIds, text) {
      if (destroyed) return;
      void text;
      const involved = fighterIds
        .map((id) => views.get(id))
        .filter((v): v is FighterView => Boolean(v));
      let x = W / 2;
      let y = FLOOR_Y - 210;
      for (const v of involved) {
        if (!v.ko) v.wobbleT = 0.35;
        x = v.baseX;
        y = v.baseY - 210;
      }
      if (involved.length > 1) {
        x = involved.reduce((a, v) => a + v.baseX, 0) / involved.length;
        y = involved.reduce((a, v) => a + v.baseY, 0) / involved.length - 220;
      }
      spawnFloatingText('=', x, y, 0x5cc8ff, 40);
      spawnHitBurst(x, y + 60, [0x5cc8ff, 0xf5c542], 7);
      shake(3, 0.2);
    },

    finale(hp) {
      if (destroyed) return;
      applyHp(hp);
      spawnBallotRain(26);
      flashRing();
      shake(8, 0.42);
    },

    ko(fighterId, hpAfter) {
      if (destroyed) return;
      applyHp(hpAfter);
      const v = views.get(fighterId);
      if (!v) return;
      v.ko = true;
      v.koT = 0;
      v.koDir = v.baseX < W / 2 ? -1 : 1;
      v.victory = false;
      v.attack = null;
      v.wobbleT = 0;
      spawnBallotRain(20);
      spawnFloatingText('K.O.!', v.baseX, v.baseY - 250, 0xf5c542, 28);
      flashRing();
      shake(10, 0.4);
    },

    victory(winnerIds) {
      if (destroyed) return;
      const winnerSet = new Set(winnerIds);
      for (const [id, v] of views) {
        if (winnerSet.has(id)) {
          v.victory = true;
          v.victoryT = 0;
          v.ko = false;
          v.koT = 0;
          v.attack = null;
          v.container.rotation = 0;
          v.container.alpha = 1;
        } else {
          // Alle Nicht-Sieger liegen am Boden – niemand steht/jubelt am Ende.
          if (!v.ko) {
            v.ko = true;
            v.koT = 0;
            v.koDir = v.baseX < W / 2 ? -1 : 1;
          }
          v.victory = false;
          v.attack = null;
          v.wobbleT = 0;
        }
      }
      if (winnerIds.length > 0) {
        const v = views.get(winnerIds[0] as string);
        if (v) spawnFloatingText('SIEG!', v.baseX, v.baseY - 300, 0xf5c542, 30);
      }
      spawnBallotRain(56);
      flashRing();
      shake(6, 0.65);
    },

    destroy() {
      if (destroyed) return;
      destroyed = true;
      ro.disconnect();
      app.ticker.remove(tick);
      particles.length = 0;
      floaters.length = 0;
      bubbles.length = 0;
      bubbleByFighter.clear();
      try {
        app.destroy({ removeView: true }, { children: true, texture: true });
      } catch {
        // Bereits zerstört / Kontext verloren – nichts mehr zu tun.
      }
    },
  };
}
