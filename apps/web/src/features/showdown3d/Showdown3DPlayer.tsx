import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { Canvas } from '@react-three/fiber';
import { AnimatePresence, motion } from 'motion/react';
import * as THREE from 'three';
import type { Commentary, CommentaryCategory, VictoryTemplate } from '@wk/content-schema';
import {
  buildBrawlTimeline,
  formatPercent,
  hpAt,
  type BrawlHitEvent,
  type BrawlTimelineEvent,
  type ShowdownScript,
} from '@wk/game-logic';
import {
  CommentaryPicker,
  isCloseRace,
  topGapPercent,
  type CommentaryContext,
} from '../showdown/commentary';
import { ShowdownSfx } from '../showdown/sfx';
import { cx } from '../../ui';
import type { StageQuality } from './resolve';
import { hashString, seededRandom, type StagedFighter } from './resolve';
import { ShowdownWorld, VICTORY_ANIM_SEC } from './stage';
import { StageScene } from './StageScene';
import { SatireBadge, ShoutBubble } from './victory/VictorySpeech';

export interface Showdown3DPlayerProps {
  script: ShowdownScript;
  fighters: StagedFighter[];
  seed: string;
  quality: StageQuality;
  sound: boolean;
  controls: boolean;
  /** Vollbild-Overlay über dem gesamten Browserfenster (Standard true) */
  fullscreen?: boolean;
  commentary?: Commentary | null;
  className?: string;
  onFinished: () => void;
}

interface ComicCue {
  key: string;
  word: string;
  x: number;
  y: number;
  rot: number;
  big: boolean;
  tone: 'yellow' | 'pink' | 'white';
  start: number;
  until: number;
}

/** Dunkle Comic-Tokens für die Vollbild-Arena (unabhängig vom Seitenthema). */
const STAGE_TOKENS = {
  '--color-bg': '#17120d',
  '--color-bg-2': '#241c12',
  '--color-surface': '#201910',
  '--color-surface-2': '#30261a',
  '--color-line': 'rgb(255 246 224 / 0.26)',
  '--color-line-strong': 'rgb(255 246 224 / 0.62)',
  '--color-ink': '#fff6e0',
  '--color-muted': '#e6d9bf',
  '--color-accent': '#ffd43b',
  '--color-accent-ink': '#1a140e',
  '--color-sky': '#8be7f2',
  '--color-paper': '#fff6e0',
  '--color-paper-2': '#ffe9bf',
  '--color-paper-ink': '#1a140e',
} as CSSProperties;

/** Zackige Comic-Explosionsform (SVG-Punkte, 24 Zacken). */
const BURST_POINTS = (() => {
  const pts: string[] = [];
  const spikes = 14;
  for (let i = 0; i < spikes * 2; i++) {
    const a = (i / (spikes * 2)) * Math.PI * 2 - Math.PI / 2;
    const r = i % 2 === 0 ? 98 : 67 + ((i * 37) % 11);
    pts.push(`${(Math.cos(a) * r).toFixed(1)},${(Math.sin(a) * r * 0.7).toFixed(1)}`);
  }
  return pts.join(' ');
})();

const BIG_MOVE_SET = new Set<string>([
  'roundhouse',
  'backflip_kick',
  'flying_knee',
  'spinning_backfist',
  'dropkick',
  'superman_punch',
  'suplex',
]);

const MOVE_WORDS: Record<string, string[]> = {
  roundhouse: ['WIRBEL!', 'SCHWING!'],
  backflip_kick: ['FLIP!', 'ZACK!'],
  flying_knee: ['FLIEG!', 'ZACK!'],
  spinning_backfist: ['WHAM!', 'SCHWING!'],
  dropkick: ['BÄM!', 'KLATSCH!'],
  superman_punch: ['WHAM!', 'FLIEG!'],
  suplex: ['KRACH!', 'WUMMS!'],
  body_slam: ['KRACH!', 'BUMMS!'],
  uppercut: ['WUMMS!', 'POW!'],
  spin_kick: ['WIRBEL!', 'ZACK!'],
  kick: ['PATSCH!', 'ZACK!'],
  hook: ['WHAM!', 'POW!'],
  jab: ['POW!', 'ZACK!'],
};

function buildComicCues(timeline: ShowdownWorld['timeline'], seed: string): ComicCue[] {
  const words = [
    'POW!',
    'ZACK!',
    'WUMMS!',
    'KLATSCH!',
    'BUMMS!',
    'WHAM!',
    'KRACH!',
    'FLIEG!',
    'PLONK!',
    'PENG!',
  ];
  const clashWords = ['KLATSCH!', 'KLIRR!', 'WHAM!', 'ZACK!'];
  const counterWords = ['KONTER!', 'ZACK!', 'PENG!'];
  const tauntWords = ['HA!', 'HMM!', 'PFFT!', 'NA, NA!'];
  const pick = (list: string[]): string => list[Math.floor(rnd() * list.length)] ?? 'POW!';
  const rnd = seededRandom(hashString(`${seed}:comic`));
  const out: ComicCue[] = [];
  let idx = 0;
  for (const ev of timeline.events) {
    let big = false;
    let dur = 700;
    let word: string | null = null;
    let forceTone: ComicCue['tone'] | null = null;
    if (ev.type === 'hit') {
      const isBigMove = BIG_MOVE_SET.has(ev.move);
      if (ev.big) {
        big = true;
        dur = 1080;
        word = pick(MOVE_WORDS[ev.move] ?? words);
      } else if (ev.counter) {
        dur = 700;
        word = pick(counterWords);
        forceTone = rnd() < 0.5 ? 'pink' : 'yellow';
      } else if (isBigMove) {
        dur = 760;
        word = pick(MOVE_WORDS[ev.move] ?? words);
      } else if (ev.comboLength >= 3 && ev.comboIndex === ev.comboLength - 1) {
        dur = 640;
        word = pick(words);
      } else {
        continue;
      }
    } else if (ev.type === 'clash') {
      big = true;
      dur = 820;
      word = pick(clashWords);
    } else if (ev.type === 'ko') {
      // K.O. hat einen eigenen großen Comic-Burst (koOverlay) – kein doppelter Schriftzug
      continue;
    } else if (ev.type === 'taunt') {
      big = false;
      dur = 850;
      word = pick(tauntWords);
      forceTone = 'white';
    } else {
      continue;
    }
    const left = rnd() < 0.5;
    const tone: ComicCue['tone'] =
      forceTone ??
      (big
        ? rnd() < 0.24
          ? 'pink'
          : 'yellow'
        : rnd() < 0.5
          ? 'white'
          : 'yellow');
    out.push({
      key: `${ev.type}:${Math.round(ev.time)}:${idx++}`,
      word: word ?? pick(words),
      x: left ? 24 + rnd() * 14 : 62 + rnd() * 14,
      y: 26 + rnd() * 20,
      rot: (rnd() - 0.5) * 18,
      big,
      tone,
      start: ev.time,
      until: ev.time + dur,
    });
  }
  return out;
}

interface BannerState {
  key: string;
  kind: 'round' | 'finale' | 'tie';
  round?: number;
  topicTitle?: string;
  topicValues?: Record<string, number | null>;
}

interface KoOverlayState {
  key: string;
  name: string;
}

interface VictoryUiState {
  key: string;
  template: VictoryTemplate;
  tie: boolean;
  caption: string;
  shout: string | null;
  shoutSource: string | null;
  satire: boolean;
  winnerIds: string[];
  winnerNames: string;
  elapsed: number;
  triumph: boolean;
  views: number | null;
}

function isDarkColor(hex: string): boolean {
  const m = /^#([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return false;
  const n = parseInt(m[1]!, 16);
  const r = (n >> 16) & 0xff;
  const g = (n >> 8) & 0xff;
  const b = n & 0xff;
  return 0.299 * r + 0.587 * g + 0.114 * b < 70;
}

function bannerAt(
  timeline: ShowdownWorld['timeline'],
  tMs: number,
): BannerState | null {
  let active: BannerState | null = null;
  for (const ev of timeline.events) {
    if (ev.type === 'round_start') {
      if (tMs >= ev.time && tMs < ev.time + 2900) {
        active = {
          key: `round:${ev.round}`,
          kind: 'round',
          round: ev.round,
          topicTitle: ev.topicTitle,
          topicValues: ev.topicValues,
        };
      }
    } else if (ev.type === 'finale') {
      if (tMs >= ev.time && tMs < ev.time + 2700) {
        active = { key: 'finale', kind: 'finale' };
      }
    } else if (ev.type === 'tie' && ev.round !== undefined) {
      if (tMs >= ev.time && tMs < ev.time + 2300) {
        active = { key: `tie:${ev.round}`, kind: 'tie', round: ev.round };
      }
    }
  }
  return active;
}

function koOverlayAt(
  timeline: ShowdownWorld['timeline'],
  tMs: number,
  nameOf: (id: string) => string,
): KoOverlayState | null {
  let active: KoOverlayState | null = null;
  for (const ev of timeline.events) {
    if (ev.type !== 'ko') continue;
    if (tMs >= ev.time && tMs < ev.time + 1900) {
      active = { key: `ko:${ev.time}:${ev.fighterId}`, name: nameOf(ev.fighterId) };
    }
  }
  return active;
}

export function Showdown3DPlayer({
  script,
  fighters,
  seed,
  quality,
  sound,
  controls,
  fullscreen = true,
  commentary,
  className,
  onFinished,
}: Showdown3DPlayerProps) {
  const fighterById = useMemo(() => new Map(fighters.map((f) => [f.partyId, f])), [fighters]);
  const timeline = useMemo(() => buildBrawlTimeline(script, { seed }), [script, seed]);
  const world = useMemo(() => new ShowdownWorld(fighters, seed, timeline), [fighters, seed, timeline]);
  const worldSeed = useMemo(() => hashString(seed), [seed]);
  const comicCues = useMemo(() => buildComicCues(timeline, seed), [timeline, seed]);
  const ids = timeline.introOrder;

  const rootRef = useRef<HTMLDivElement>(null);
  const sfxRef = useRef<ShowdownSfx | null>(null);
  if (!sfxRef.current) sfxRef.current = new ShowdownSfx(sound);

  const [canvasReady, setCanvasReady] = useState(false);
  const [soundOn, setSoundOn] = useState(sound);
  const [speed, setSpeed] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [fsNotice, setFsNotice] = useState<string | null>(null);
  const [slowmo, setSlowmo] = useState(false);
  const [slowKind, setSlowKind] = useState<'none' | 'bounce' | 'counter' | 'knockdown' | 'ko'>('none');
  const [comic, setComic] = useState<ComicCue | null>(null);
  const fsNoticeTimer = useRef<number | null>(null);
  const fsRequestedRef = useRef(false);

  const [hp, setHp] = useState<Record<string, number>>(() =>
    Object.fromEntries(ids.map((id) => [id, 100])),
  );
  const [banner, setBanner] = useState<BannerState | null>(null);
  const [koOverlay, setKoOverlay] = useState<KoOverlayState | null>(null);
  const [victoryUi, setVictoryUi] = useState<VictoryUiState | null>(null);
  const [showIntro, setShowIntro] = useState(true);
  // Nach der letzten Runde zeigt das HUD die exakten Prozente der Auswertung
  const [afterRounds, setAfterRounds] = useState(false);
  const [commentaryLine, setCommentaryLine] = useState<string | null>(null);
  const [finishedVisual, setFinishedVisual] = useState(false);
  const finishedRef = useRef(false);
  const onFinishedRef = useRef(onFinished);
  useEffect(() => {
    onFinishedRef.current = onFinished;
  }, [onFinished]);

  /* ---------------- Vollbild + Fokus + Scroll-Sperre ---------------- */

  useEffect(() => {
    const onChange = () => {
      const active = typeof document !== 'undefined' && document.fullscreenElement === rootRef.current;
      setIsFullscreen(active);
      if (!active) fsRequestedRef.current = false;
    };
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  useEffect(() => {
    if (!fullscreen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const focusTimer = window.setTimeout(() => {
      rootRef.current?.focus({ preventScroll: true });
    }, 40);
    return () => {
      window.clearTimeout(focusTimer);
      document.body.style.overflow = prevOverflow;
    };
  }, [fullscreen]);

  useEffect(
    () => () => {
      if (fsNoticeTimer.current !== null) window.clearTimeout(fsNoticeTimer.current);
      if (
        typeof document !== 'undefined' &&
        document.fullscreenElement &&
        fsRequestedRef.current
      ) {
        fsRequestedRef.current = false;
        void document.exitFullscreen().catch(() => undefined);
      }
    },
    [],
  );

  const showFsNotice = useCallback((text: string) => {
    setFsNotice(text);
    if (fsNoticeTimer.current !== null) window.clearTimeout(fsNoticeTimer.current);
    fsNoticeTimer.current = window.setTimeout(() => setFsNotice(null), 3000);
  }, []);

  const toggleFullscreen = useCallback(() => {
    if (typeof document === 'undefined') return;
    try {
      if (document.fullscreenElement) {
        fsRequestedRef.current = false;
        void document.exitFullscreen().catch(() => undefined);
        return;
      }
      const el = rootRef.current ?? document.documentElement;
      if (typeof el.requestFullscreen === 'function') {
        fsRequestedRef.current = true;
        void el.requestFullscreen().catch(() => {
          fsRequestedRef.current = false;
          showFsNotice('Vollbild nicht verfügbar – die Arena füllt das Fenster bereits.');
        });
      } else {
        showFsNotice('Vollbild nicht verfügbar – die Arena füllt das Fenster bereits.');
      }
    } catch {
      fsRequestedRef.current = false;
      showFsNotice('Vollbild nicht verfügbar – die Arena füllt das Fenster bereits.');
    }
  }, [showFsNotice]);

  const closeRace = useMemo(() => isCloseRace(script), [script]);
  const valueById = useMemo(() => {
    const m = new Map<string, number | null>();
    for (const p of script.placements) m.set(p.partyId, p.percent);
    return m;
  }, [script]);
  const shortOf = useCallback(
    (id: string) => fighterById.get(id)?.short ?? id,
    [fighterById],
  );
  const nameOf = useCallback(
    (id: string) => {
      const f = fighterById.get(id);
      if (!f) return id;
      return f.logoOnly ? f.partyName : f.name;
    },
    [fighterById],
  );

  /* ---------------- Audio ---------------- */

  useEffect(() => {
    const s = sfxRef.current;
    if (!s) return;
    s.setEnabled(soundOn);
  }, [soundOn]);

  useEffect(() => {
    setSoundOn(sound);
  }, [sound]);

  useEffect(() => {
    const s = sfxRef.current;
    if (!s) return;
    s.unlock();
    const unlock = () => s.unlock();
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
      s.stopSpeech();
      s.dispose();
    };
  }, []);

  useEffect(() => {
    world.setSpeed(speed);
  }, [speed, world]);

  /* ---------------- Kommentator / Events / Cues ---------------- */

  useEffect(() => {
    const picker = new CommentaryPicker({
      seed: `${seed}:${timeline.durationMs}`,
      commentary: commentary ?? null,
      minIntervalMs: 2500,
    });
    let lastTopic = '';
    const s = sfxRef.current;

    const contextFor = (
      ev: BrawlTimelineEvent,
      overrides: Partial<CommentaryContext> = {},
    ): CommentaryContext => {
      const ctx: CommentaryContext = {
        topic: lastTopic || undefined,
        percent: undefined,
        ...overrides,
      };
      if (ev.type === 'intro') ctx.topic = undefined;
      return ctx;
    };

    const say = (
      ev: BrawlTimelineEvent,
      category: CommentaryCategory,
      overrides: Partial<CommentaryContext>,
      speak: boolean,
    ): void => {
      const line = picker.pick(category, ev.time, contextFor(ev, overrides));
      if (!line) return;
      setCommentaryLine(line);
      if (speak) s?.speak(line);
    };

    const comebackFor = (ev: BrawlHitEvent): boolean => {
      const a = valueById.get(ev.attackerId);
      const d = valueById.get(ev.defenderId);
      return typeof a === 'number' && typeof d === 'number' && a < d;
    };

    world.onCue = (cue) => {
      const sfx = sfxRef.current;
      if (!sfx) return;
      switch (cue) {
        case 'plane':
          sfx.planeFlyby();
          break;
        case 'wumms':
          sfx.wumms();
          break;
        case 'alphorn':
          sfx.alphorn();
          break;
        case 'cowbell':
          sfx.cowbell();
          break;
        case 'shutter':
          sfx.shutter();
          break;
        case 'party':
          sfx.cheer();
          break;
        case 'pop':
          sfx.tick();
          break;
        case 'jet':
          sfx.jet();
          break;
        case 'door':
          sfx.door();
          break;
        case 'poof':
          sfx.poof();
          break;
        case 'cash':
          sfx.cash();
          break;
        case 'thud':
          sfx.thud();
          break;
        case 'stamp':
          sfx.stamp();
          break;
        case 'fog':
          sfx.fog();
          break;
        case 'paper':
          sfx.paper();
          break;
        case 'drypop':
          sfx.dryPop();
          break;
        case 'fan':
          sfx.fan();
          break;
        case 'clank':
          sfx.clank();
          break;
        case 'lidSlam':
          sfx.lidSlam();
          break;
        case 'gull':
          sfx.gull();
          break;
        case 'shipBell':
          sfx.shipBell();
          break;
        case 'heart':
          sfx.heart();
          break;
        case 'triumph':
          sfx.cheer();
          sfx.rustle(1.0);
          break;
        case 'rope':
          sfx.rope();
          break;
        default:
          break;
      }
    };

    world.onEvent = (ev) => {
      const sfx = sfxRef.current;
      switch (ev.type) {
        case 'intro': {
          sfx?.bell();
          say(ev, 'intro', {}, true);
          break;
        }
        case 'round_start': {
          lastTopic = ev.topicTitle;
          sfx?.tick();
          const closeNow = closeRace && (ev.round === 1 || ev.round % 2 === 1);
          if (closeNow) {
            const gap = topGapPercent(script);
            const gapText =
              gap !== null ? `${gap.toLocaleString('de-DE')} Prozentpunkte` : 'wenige Prozentpunkte';
            say(ev, 'close_race', { topic: ev.topicTitle, percent: gapText }, true);
          } else {
            say(ev, 'round_start', { topic: ev.topicTitle }, true);
          }
          break;
        }
        case 'hit': {
          if (sfx) {
            const strength = Math.min(1.35, 0.78 + ev.damage * 0.07 + (ev.big ? 0.22 : 0));
            if (ev.move === 'body_slam' || ev.move === 'suplex' || ev.move === 'dropkick') {
              sfx.slam();
            } else if (
              ev.move === 'kick' ||
              ev.move === 'spin_kick' ||
              ev.move === 'roundhouse' ||
              ev.move === 'backflip_kick' ||
              ev.move === 'flying_knee'
            ) {
              sfx.kick(strength);
            } else if (
              ev.big ||
              ev.counter ||
              ev.move === 'uppercut' ||
              ev.move === 'superman_punch' ||
              ev.move === 'spinning_backfist'
            ) {
              sfx.heavyHit(strength);
            } else {
              sfx.hit(strength);
            }
            if (ev.big) sfx.whoosh();
          }
          const attacker = shortOf(ev.attackerId);
          const defender = shortOf(ev.defenderId);
          const topic = ev.topicTitle ?? lastTopic;
          const comeback = comebackFor(ev);
          if (ev.big) {
            if (comeback) {
              say(ev, 'comeback', { topic, attacker, defender }, true);
            } else if (ev.reaction === 'knockdown') {
              say(ev, 'knockdown', { topic, attacker, defender }, false);
            } else {
              say(ev, 'big_hit', { topic, attacker, defender }, false);
            }
          } else if (ev.comboLength >= 2 && ev.comboIndex === 0) {
            say(ev, 'combo', { topic, attacker, defender }, false);
          } else if (comeback && ev.counter) {
            say(ev, 'comeback', { topic, attacker, defender }, false);
          } else {
            say(ev, 'hit', { topic, attacker, defender }, false);
          }
          break;
        }
        case 'clash': {
          sfx?.clash();
          const attacker = shortOf(ev.fighterAId);
          const defender = shortOf(ev.fighterBId);
          say(ev, 'combo', { topic: lastTopic || undefined, attacker, defender }, false);
          break;
        }
        case 'taunt': {
          sfx?.tick();
          break;
        }
        case 'block': {
          sfx?.block();
          say(ev, 'dodge', { topic: ev.topicTitle ?? lastTopic, attacker: shortOf(ev.attackerId), defender: shortOf(ev.defenderId) }, false);
          break;
        }
        case 'dodge': {
          sfx?.whoosh();
          say(ev, 'dodge', { topic: ev.topicTitle ?? lastTopic, attacker: shortOf(ev.attackerId), defender: shortOf(ev.defenderId) }, false);
          break;
        }
        case 'tie': {
          sfx?.tick();
          say(ev, 'tie', {}, false);
          break;
        }
        case 'finale': {
          sfx?.bell();
          say(ev, 'finale', {}, true);
          break;
        }
        case 'ko': {
          sfx?.ko();
          sfx?.rustle(0.65);
          if (timeline.victoryAt === null || ev.time <= timeline.victoryAt - 2700) {
            say(
              ev,
              'ko',
              {
                attacker: ev.attackerId ? shortOf(ev.attackerId) : undefined,
                defender: shortOf(ev.fighterId),
              },
              true,
            );
          }
          break;
        }
        case 'victory': {
          sfx?.cheer();
          sfx?.rustle(1.2);
          const winner = ev.winnerIds.map(shortOf).join(' & ');
          const pct = ev.percent !== null ? formatPercent(ev.percent) : undefined;
          say(ev, 'victory', { winner, percent: pct }, true);
          break;
        }
        case 'end': {
          if (timeline.victoryAt === null) {
            say(ev, 'no_result', {}, true);
          }
          break;
        }
      }
    };

    return () => {
      world.onEvent = null;
      world.onCue = null;
    };
  }, [world, timeline, seed, commentary, closeRace, script, valueById, shortOf]);

  /* ---------------- UI-Polling aus der Timeline ---------------- */

  const finishOnce = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    setFinishedVisual(true);
    onFinishedRef.current();
  }, []);

  useEffect(() => {
    let raf = 0;
    let lastHpSig = '';
    let lastBannerKey = '__none__';
    let lastKoKey = '__none__';
    let lastVictorySig = '';
    let lastIntro = true;
    let lastAfterRounds = false;
    let lastComicKey = '__none__';
    let lastSlow = false;
    let lastSlowKind: 'none' | 'bounce' | 'counter' | 'knockdown' | 'ko' = 'none';
    let localFinished = false;

    const tick = () => {
      const tMs = world.getTimeMs();
      const hpSig = ids.map((id) => hpAt(timeline, id, tMs).toFixed(1)).join('|');
      if (hpSig !== lastHpSig) {
        lastHpSig = hpSig;
        const next: Record<string, number> = {};
        for (const id of ids) next[id] = hpAt(timeline, id, tMs);
        setHp(next);
      }

      const b = bannerAt(timeline, tMs);
      const bKey = b?.key ?? '__none__';
      if (bKey !== lastBannerKey) {
        lastBannerKey = bKey;
        setBanner(b);
      }

      const k = koOverlayAt(timeline, tMs, nameOf);
      const kKey = k?.key ?? '__none__';
      if (kKey !== lastKoKey) {
        lastKoKey = kKey;
        setKoOverlay(k);
      }

      let vUi: VictoryUiState | null = null;
      if (timeline.victoryAt !== null && tMs >= timeline.victoryAt) {
        const victoryEv = timeline.events.find((e) => e.type === 'victory');
        const winnerIds = victoryEv?.type === 'victory' ? victoryEv.winnerIds : script.winnerIds;
        const tie = winnerIds.length > 1;
        const first = fighterById.get(winnerIds[0] ?? '');
        const template: VictoryTemplate = tie
          ? 'generic_dance'
          : first?.victory.template ?? 'generic_dance';
        const caption = tie ? 'KOALITIONSVERHANDLUNGEN!' : first?.victory.caption ?? 'Siegertanz!';
        const elapsed = (tMs - timeline.victoryAt) / 1000;
        const triumph = elapsed >= VICTORY_ANIM_SEC;
        const views =
          template === 'selfie_viral'
            ? Math.round(1240 + Math.pow(Math.max(0, elapsed), 2.1) * 3150)
            : template === 'rent_cap_smash'
              ? Math.round(12400 + Math.pow(Math.max(0, elapsed), 2.2) * 186000)
              : null;
        const shout = tie ? null : first?.victory.shout ?? null;
        const shoutSource = tie ? null : (first?.victory.shout_source ?? null);
        const satire = !tie && template !== 'generic_dance' && first?.victory.satire !== false;
        vUi = {
          key: `${timeline.victoryAt}:${template}`,
          template,
          tie,
          caption,
          shout,
          shoutSource,
          satire,
          winnerIds,
          winnerNames: winnerIds.map(nameOf).join(' & '),
          elapsed,
          triumph,
          views,
        };
      }
      const vSig = vUi
        ? `${vUi.key}:${vUi.triumph}:${Math.floor(vUi.elapsed * 10)}`
        : '__none__';
      if (vSig !== lastVictorySig) {
        lastVictorySig = vSig;
        setVictoryUi(vUi);
      }

      const afterNow = tMs >= timeline.roundsEndMs;
      if (afterNow !== lastAfterRounds) {
        lastAfterRounds = afterNow;
        setAfterRounds(afterNow);
      }

      const introNow = tMs < Math.min(timeline.introMs, 4300);
      if (introNow !== lastIntro) {
        lastIntro = introNow;
        setShowIntro(introNow);
      }

      // Comic-Onomatopoesie zu Großtreffern / Clashes / K.O.s
      let activeComic: ComicCue | null = null;
      for (const cue of comicCues) {
        if (tMs >= cue.start && tMs < cue.until) activeComic = cue;
      }
      const comicKey = activeComic?.key ?? '__none__';
      if (comicKey !== lastComicKey) {
        lastComicKey = comicKey;
        setComic(activeComic);
      }

      // Zeitlupen-Indikator (Slow-Motion-Highlight) inkl. Art (K.O./Knockdown/Konter)
      const slowNow = world.isSlowmo();
      if (slowNow !== lastSlow) {
        lastSlow = slowNow;
        setSlowmo(slowNow);
      }
      const sk = world.getSlowmoKind();
      if (sk !== lastSlowKind) {
        lastSlowKind = sk;
        setSlowKind(sk);
      }

      if (!localFinished && tMs >= timeline.durationMs) {
        localFinished = true;
        setFinishedVisual(true);
        finishOnce();
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [world, timeline, ids, fighterById, nameOf, script, finishOnce, comicCues]);

  const skip = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    sfxRef.current?.stopSpeech();
    setFinishedVisual(true);
    onFinishedRef.current();
  }, []);

  const toggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    const s = sfxRef.current;
    if (s) {
      s.setEnabled(next);
      if (next) s.unlock();
    }
  };

  const winnerNames = victoryUi ? victoryUi.winnerNames : '';
  const ctrlBtn =
    'pointer-events-auto inline-flex items-center gap-1 rounded-full border border-white/20 bg-[#060b1b]/85 px-2.5 py-1.5 text-[0.68rem] font-semibold text-ink shadow-[0_2px_10px_rgba(0,0,0,0.45)] backdrop-blur-sm transition hover:border-accent/60 hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:px-3 sm:py-2 sm:text-xs';

  const stageContent = (
    <div
      ref={rootRef}
      tabIndex={-1}
      role="dialog"
      aria-modal={fullscreen ? true : undefined}
      aria-label="Wahlkampf – 3D-Arena"
      data-dark-scope=""
      style={STAGE_TOKENS}
      className={cx(
        fullscreen
          ? 'fixed inset-0 z-[120] h-[100dvh] w-[100dvw] overflow-hidden bg-[#070d1f] outline-none select-none'
          : 'relative aspect-video max-h-[68dvh] w-full overflow-hidden rounded-[var(--radius-card)] bg-[#070d1f] ring-1 ring-line outline-none',
        className,
      )}
    >
      <div className="absolute inset-0" aria-hidden="true">
        <Canvas
          shadows={quality === 'high' ? 'percentage' : false}
          dpr={[1, quality === 'high' ? 2 : 1.5]}
          camera={{ fov: 44, position: [0, 4.05, 10.4], near: 0.1, far: 90 }}
          style={{ position: 'absolute', inset: 0 }}
          gl={{ antialias: quality === 'high', powerPreference: 'high-performance', alpha: false }}
          onCreated={({ gl }) => {
            gl.setClearColor('#070d1f');
            gl.toneMapping = THREE.ACESFilmicToneMapping;
            gl.toneMappingExposure = 1.04;
            setCanvasReady(true);
          }}
        >
          <StageScene world={world} quality={quality} seed={worldSeed} />
        </Canvas>
      </div>

      {/* Speedlines / Fokus-Effekt in der Zeitlupe */}
      <AnimatePresence>
        {slowmo && !victoryUi && (
          <motion.div
            key="speedlines"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="pointer-events-none absolute inset-0 z-[15] overflow-hidden"
            aria-hidden="true"
          >
            <motion.div
              className="absolute -inset-[45%]"
              style={{
                background:
                  slowKind === 'ko'
                    ? 'repeating-conic-gradient(from 0deg, rgba(255,255,255,0) 0deg 4.2deg, rgba(255,241,190,0.72) 4.7deg 5.1deg, rgba(255,255,255,0) 5.6deg 8.8deg)'
                    : slowKind === 'knockdown'
                      ? 'repeating-conic-gradient(from 0deg, rgba(255,255,255,0) 0deg 4.6deg, rgba(255,255,255,0.5) 5.0deg 5.3deg, rgba(255,255,255,0) 5.8deg 9.2deg)'
                      : 'repeating-conic-gradient(from 0deg, rgba(255,255,255,0) 0deg 5.2deg, rgba(255,255,255,0.32) 5.6deg 5.9deg, rgba(255,255,255,0) 6.4deg 10.5deg)',
                maskImage:
                  'radial-gradient(ellipse at 50% 48%, transparent 0 30%, black 55% 82%, transparent 100%)',
                WebkitMaskImage:
                  'radial-gradient(ellipse at 50% 48%, transparent 0 30%, black 55% 82%, transparent 100%)',
              }}
              animate={{ rotate: 360 }}
              transition={{
                repeat: Infinity,
                ease: 'linear',
                duration: slowKind === 'ko' ? 8.5 : 14,
              }}
            />
            <div
              className="absolute inset-0"
              style={{
                boxShadow:
                  slowKind === 'ko'
                    ? 'inset 0 0 150px 34px rgba(255,212,59,0.26)'
                    : 'inset 0 0 110px 18px rgba(255,255,255,0.14)',
              }}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Lebensbalken-HUD – ausschließlich aus der Timeline (hpAt).
          Lebensbalken = Übereinstimmung: nach der letzten Runde steht jeder Balken
          exakt auf der Gesamtübereinstimmung der Auswertung. */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-30 flex justify-center px-1.5 pt-1.5 sm:px-3 sm:pt-2.5">
        <div
          role="group"
          aria-label="Lebensbalken (Übereinstimmung in Prozent)"
          className="flex w-full max-w-[82rem] items-stretch gap-1 sm:gap-2"
        >
          {ids.map((id) => {
            const f = fighterById.get(id);
            const value = hp[id] ?? 100;
            const pct = Math.max(0, Math.min(100, value));
            const rawColor = f?.color ?? '#f5c542';
            const isDark = isDarkColor(rawColor);
            const barColor = isDark ? '#cfd6e6' : rawColor;
            const rounded = Math.round(pct);
            const ko = rounded <= 0;
            const exact = afterRounds ? (valueById.get(id) ?? null) : null;
            const label = exact !== null ? formatPercent(exact) : `${rounded} %`;
            return (
              <div
                key={id}
                className={cx(
                  'min-w-0 flex-1 rounded-lg border border-white/15 bg-[#070b18]/82 px-1 py-1 backdrop-blur-sm sm:px-2.5 sm:py-1.5',
                  ko && 'opacity-60',
                )}
                style={{ boxShadow: `0 0 12px -6px ${rawColor}` }}
                aria-label={`${f?.logoOnly ? f.partyName : f?.name ?? id}: ${ko ? 'K.O.' : `${label} Übereinstimmung`}`}
              >
                <div className="flex items-center justify-between gap-1 sm:gap-1.5">
                  <span
                    className="shrink-0 rounded px-1 py-0.5 font-arcade text-[0.36rem] leading-none sm:text-[0.5rem]"
                    style={{ background: rawColor, color: f?.textColor ?? '#ffffff' }}
                  >
                    <span className="sm:hidden">{(f?.short ?? id).split('/')[0]}</span>
                    <span className="hidden sm:inline">{f?.short ?? id}</span>
                  </span>
                  <span className="hidden min-w-0 flex-1 truncate text-[0.64rem] font-semibold text-ink/90 md:inline">
                    {(f?.logoOnly ? f.partyName : f?.name) ?? id}
                  </span>
                  <span
                    className={cx(
                      'shrink-0 font-arcade text-[0.38rem] tabular-nums sm:text-[0.48rem]',
                      ko ? 'text-red-300' : 'text-muted',
                    )}
                  >
                    {ko ? 'K.O.' : label}
                  </span>
                </div>
                <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-black/55 ring-1 ring-white/10 sm:h-2">
                  <div
                    className="h-full rounded-full transition-[width] duration-150 ease-out"
                    style={{
                      width: `${pct}%`,
                      background: `linear-gradient(90deg, ${barColor}, #ffffffdd)`,
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Zeitlupen-Indikator (Slow-Motion-Highlight) */}
      <AnimatePresence>
        {slowmo && !victoryUi && (
          <motion.div
            key="slowmo"
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="pointer-events-none absolute left-2 top-[3.4rem] z-30 sm:left-3 sm:top-[3.8rem]"
          >
            <div className="inline-flex items-center gap-1.5 rounded-md border-2 border-[#0b1020] bg-accent px-2 py-1 font-arcade text-[0.44rem] uppercase leading-none text-[#1a1405] shadow-[2px_2px_0_#0b1020] sm:text-[0.54rem]">
              <span
                className="inline-block size-1.5 animate-pulse rounded-full bg-[#c1121f]"
                aria-hidden="true"
              />
              {slowKind === 'ko'
                ? 'Zeitlupe · K.O.'
                : slowKind === 'knockdown'
                  ? 'Zeitlupe · Knockdown'
                  : slowKind === 'counter'
                    ? 'Zeitlupe · Konter'
                    : 'Zeitlupe'}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {fsNotice && (
        <div className="pointer-events-none absolute inset-x-0 top-[3.4rem] z-40 flex justify-center px-3">
          <div
            role="status"
            className="max-w-[92%] rounded-full border border-accent/50 bg-[#060b1b]/92 px-3 py-1.5 text-center text-[0.68rem] font-semibold text-accent shadow-lg backdrop-blur-sm sm:text-xs"
          >
            {fsNotice}
          </div>
        </div>
      )}

      {/* Runden-Banner (pausiert den Kampf NICHT) */}
      <AnimatePresence>
        {banner && !koOverlay && (
          <motion.div
            key={banner.key}
            initial={{ opacity: 0, scale: 0.9, y: -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96 }}
            transition={{ duration: 0.25 }}
            className="pointer-events-none absolute inset-x-0 top-[15%] z-20 flex justify-center px-3 sm:top-[13%]"
          >
            <div className="rounded-xl border border-accent/45 bg-[#060b1b]/78 px-4 py-2 text-center shadow-[0_0_34px_-8px_var(--color-accent)] backdrop-blur-sm">
              {banner.kind === 'round' && (
                <>
                  <div className="font-arcade text-[clamp(0.5rem,1.35vw,0.9rem)] leading-relaxed text-accent">
                    THEMA: {(banner.topicTitle ?? '').toUpperCase()}
                  </div>
                  <div className="mt-0.5 font-arcade text-[0.42rem] text-muted sm:text-[0.48rem]">
                    RUNDE {banner.round}
                  </div>
                  {banner.topicValues && (
                    <div className="mt-1.5 flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
                      {ids.map((id) => {
                        const f = fighterById.get(id);
                        const val = banner.topicValues?.[id] ?? null;
                        return (
                          <span
                            key={id}
                            className="inline-flex items-center gap-1 text-[0.62rem] font-semibold text-ink/90 sm:text-xs"
                          >
                            <span
                              aria-hidden="true"
                              className="inline-block size-2 rounded-sm ring-1 ring-white/30"
                              style={{ background: f?.color ?? '#f5c542' }}
                            />
                            <span className="font-arcade text-[0.48rem] text-muted">
                              {f?.short ?? id}
                            </span>
                            <span className="tabular-nums">{formatPercent(val)}</span>
                          </span>
                        );
                      })}
                    </div>
                  )}
                </>
              )}
              {banner.kind === 'finale' && (
                <>
                  <div className="font-arcade text-[clamp(0.55rem,1.5vw,1rem)] leading-relaxed text-accent">
                    FINALE – AUSZÄHLUNG!
                  </div>
                  <div className="mt-0.5 text-[0.62rem] font-semibold text-muted sm:text-xs">
                    Balken = Gesamtübereinstimmung – wie in der Auswertung
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
                    {ids.map((id) => {
                      const f = fighterById.get(id);
                      const val = script.finale.hp[id] ?? null;
                      return (
                        <span
                          key={id}
                          className="inline-flex items-center gap-1 text-[0.62rem] font-semibold text-ink/90 sm:text-xs"
                        >
                          <span
                            aria-hidden="true"
                            className="inline-block size-2 rounded-sm ring-1 ring-white/30"
                            style={{ background: f?.color ?? '#f5c542' }}
                          />
                          <span className="font-arcade text-[0.48rem] text-muted">
                            {f?.short ?? id}
                          </span>
                          <span className="tabular-nums">{formatPercent(val)}</span>
                        </span>
                      );
                    })}
                  </div>
                </>
              )}
              {banner.kind === 'tie' && (
                <div className="font-arcade text-[clamp(0.5rem,1.3vw,0.85rem)] leading-relaxed text-accent">
                  GLEICHSTAND – KOALITIONSVERHANDLUNGEN!
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Comic-Onomatopoesie zu Großtreffern, Clashes und K.O.s */}
      <AnimatePresence>
        {comic && !victoryUi && (
          <motion.div
            key={comic.key}
            className="pointer-events-none absolute z-20"
            style={{ left: `${comic.x}%`, top: `${comic.y}%` }}
            initial={{ x: '-50%', y: '-50%', opacity: 0, scale: 0.3, rotate: comic.rot - 24 }}
            animate={{
              x: '-50%',
              y: '-50%',
              opacity: 1,
              scale: [0.45, 1.14, 1],
              rotate: comic.rot,
            }}
            exit={{ x: '-50%', y: '-50%', opacity: 0, scale: 0.65 }}
            transition={{ duration: 0.34, times: [0, 0.55, 1] }}
          >
            <div className="relative select-none">
              <svg
                viewBox="-105 -75 210 150"
                className={cx(
                  'block h-auto overflow-visible drop-shadow-[4px_5px_0_rgba(8,12,24,0.7)]',
                  comic.big
                    ? 'w-[clamp(6rem,15vw,12rem)]'
                    : 'w-[clamp(4.4rem,11vw,8.5rem)]',
                )}
                aria-hidden="true"
              >
                <polygon
                  points={BURST_POINTS}
                  fill={
                    comic.tone === 'yellow'
                      ? '#ffd224'
                      : comic.tone === 'pink'
                        ? '#ff8fb8'
                        : '#fff8e7'
                  }
                  stroke="#0b1020"
                  strokeWidth="7"
                  strokeLinejoin="round"
                />
                <polygon
                  points={BURST_POINTS}
                  fill="none"
                  stroke="#ffffff"
                  strokeOpacity="0.35"
                  strokeWidth="2.5"
                  strokeLinejoin="round"
                  transform="scale(0.82)"
                />
              </svg>
              <span className="absolute inset-0 flex items-center justify-center">
                <span
                  className={cx(
                    'font-display uppercase leading-none tracking-tight text-[#0b1020]',
                    comic.big
                      ? 'text-[clamp(1.5rem,4.6vw,3.4rem)]'
                      : 'text-[clamp(1.05rem,3.2vw,2.3rem)]',
                  )}
                  style={{
                    transform: `rotate(${comic.rot * -0.35}deg)`,
                    textShadow: '2px 2px 0 #fff8e7',
                  }}
                >
                  {comic.word}
                </span>
              </span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Intro-Namenskarten */}
      {showIntro && !victoryUi && (
        <motion.div
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4, duration: 0.3 }}
          role="note"
          className="pointer-events-none absolute inset-x-0 top-[3.4rem] z-20 flex justify-center px-3 sm:top-[4.1rem]"
        >
          <div className="max-w-[min(92%,34rem)] rounded-lg border border-accent/45 bg-[#060b1b]/85 px-3 py-1.5 text-center backdrop-blur-sm">
            <div className="font-arcade text-[0.46rem] leading-relaxed text-accent sm:text-[0.56rem]">
              LEBENSBALKEN = ÜBEREINSTIMMUNG
            </div>
            <div className="mt-0.5 text-[0.62rem] leading-snug text-ink/90 sm:text-xs">
              Jede Themenrunde kostet so viel, wie dort an Übereinstimmung fehlt. Am Ende zeigt
              jeder Balken genau die Prozente der Auswertung.
            </div>
          </div>
        </motion.div>
      )}
      {showIntro && !victoryUi && (
        <div className="pointer-events-none absolute left-2 top-[3.5rem] z-20 flex w-[min(46%,15rem)] flex-col gap-1.5 sm:left-3 sm:top-[4.4rem] sm:gap-2">
          {timeline.introOrder.map((id, i) => {
            const f = fighterById.get(id);
            const color = f?.color ?? '#f5c542';
            return (
              <motion.div
                key={id}
                initial={{ opacity: 0, x: -36, scale: 0.92 }}
                animate={{ opacity: 1, x: 0, scale: 1 }}
                transition={{ delay: 0.12 + i * 0.22, type: 'spring', stiffness: 320, damping: 22 }}
                className="flex items-center gap-2 rounded-lg border-2 bg-[#070b18]/85 px-2 py-1.5 backdrop-blur-sm sm:px-2.5"
                style={{ borderColor: color, boxShadow: `0 0 18px -8px ${color}` }}
              >
                <span
                  className="shrink-0 rounded px-1.5 py-1 font-arcade text-[0.48rem] leading-none sm:text-[0.55rem]"
                  style={{ background: color, color: f?.textColor ?? '#ffffff' }}
                >
                  {f?.short ?? id}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[0.72rem] font-semibold leading-tight text-ink sm:text-sm">
                    {(f?.logoOnly ? f.partyName : f?.name) ?? id}
                  </span>
                  <span className="block font-arcade text-[0.4rem] leading-tight text-accent sm:text-[0.45rem]">
                    BETRITT DEN RING
                  </span>
                </span>
              </motion.div>
            );
          })}
        </div>
      )}

      {/* K.O.-Einblendung */}
      <AnimatePresence>
        {koOverlay && (
          <motion.div
            key={koOverlay.key}
            initial={{ opacity: 0, scale: 0.5, rotate: -6 }}
            animate={{ opacity: 1, scale: 1, rotate: -4 }}
            exit={{ opacity: 0, scale: 0.85 }}
            transition={{ type: 'spring', stiffness: 380, damping: 18 }}
            className="pointer-events-none absolute left-[3%] top-[13%] z-20 sm:left-[4%] sm:top-[15%]"
          >
            {/* bewusst am Rand: die Zeitlupen-Flugbahn in der Bildmitte bleibt sichtbar */}
            <div className="relative flex h-[min(30vw,11rem)] w-[min(44vw,17rem)] items-center justify-center">
              <svg
                viewBox="-110 -74 220 148"
                className="absolute left-1/2 top-1/2 h-auto w-[min(44vw,17rem)] -translate-x-1/2 -translate-y-1/2 drop-shadow-[5px_6px_0_rgba(0,0,0,0.7)]"
                aria-hidden="true"
              >
                <polygon
                  points={BURST_POINTS}
                  fill="#ffd224"
                  stroke="#0b1020"
                  strokeWidth="6"
                  strokeLinejoin="round"
                />
                <polygon
                  points={BURST_POINTS}
                  fill="none"
                  stroke="#fff8e7"
                  strokeOpacity="0.5"
                  strokeWidth="2.5"
                  transform="scale(0.82)"
                />
              </svg>
              <div className="relative text-center">
                <div className="font-arcade text-[clamp(1.4rem,4vw,2.8rem)] leading-none text-[#0b1020] drop-shadow-[3px_3px_0_#fff8e7]">
                  K.O.!
                </div>
                <div className="mt-1 max-w-[12rem] font-arcade text-[clamp(0.42rem,0.9vw,0.62rem)] text-[#1a1405]">
                  {koOverlay.name} AUSGEZÄHLT
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Sieger-Animation: Caption + Selfie-Views */}
      <AnimatePresence>
        {victoryUi && !victoryUi.triumph && (
          <motion.div
            key={`victory-cap-${victoryUi.key}`}
            initial={{ opacity: 0, y: -14, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 260, damping: 20 }}
            className="pointer-events-none absolute inset-x-0 top-[13%] z-20 flex justify-center px-3 sm:top-[11%]"
          >
            <div className="max-w-[92%] rounded-2xl border border-accent/50 bg-[#060b1b]/85 px-5 py-2.5 text-center shadow-[0_0_42px_-10px_var(--color-accent)] backdrop-blur-sm">
              <div className="text-sm font-semibold text-ink sm:text-lg">{winnerNames}</div>
              <div className="mt-0.5 font-arcade text-[clamp(0.55rem,1.5vw,1rem)] leading-relaxed text-accent">
                {victoryUi.caption}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Satire-Kennzeichnung + Sprechblase (Ausruf mit Beleg) */}
      {victoryUi && <SatireBadge show={victoryUi.satire} subtle={victoryUi.triumph} />}
      {victoryUi && !victoryUi.triumph && (
        <ShoutBubble shout={victoryUi.shout} source={victoryUi.shoutSource} />
      )}

      {victoryUi && !victoryUi.triumph && victoryUi.views !== null && (
        <motion.div
          key={`views-${victoryUi.key}`}
          initial={{ opacity: 0, scale: 0.8, x: 20 }}
          animate={{ opacity: 1, scale: 1, x: 0 }}
          className="pointer-events-none absolute right-2 top-[24%] z-20 rounded-xl border border-pink-300/50 bg-[#1b0a19]/85 px-2.5 py-2 text-right shadow-[0_0_26px_-8px_#ff5d8f] backdrop-blur-sm sm:right-4 sm:top-[18%] sm:px-3"
        >
          <div className="font-arcade text-[0.45rem] uppercase tracking-widest text-pink-200 sm:text-[0.52rem]">
            Views
          </div>
          <div className="font-arcade text-base tabular-nums text-pink-100 sm:text-2xl">
            {victoryUi.views.toLocaleString('de-DE')}
          </div>
          <div className="mt-0.5 text-[0.58rem] font-semibold text-pink-200/90 sm:text-[0.6rem]">
            {victoryUi.template === 'rent_cap_smash'
              ? '♥ Mietendeckel geht viral'
              : '♥ viral im Plenarsaal'}
          </div>
        </motion.div>
      )}

      {/* Triumphierendes Schlussbild */}
      <AnimatePresence>
        {victoryUi && victoryUi.triumph && (
          <motion.div
            key={`triumph-${victoryUi.key}`}
            initial={{ opacity: 0, y: -12, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ type: 'spring', stiffness: 240, damping: 20 }}
            className="pointer-events-none absolute inset-x-0 top-[11%] z-20 flex justify-center px-3 sm:top-[9%]"
          >
            <div className="rounded-2xl border border-accent/55 bg-[#060b1b]/82 px-6 py-3 text-center shadow-[0_0_50px_-10px_var(--color-accent)] backdrop-blur-sm">
              <div className="font-arcade text-[clamp(0.7rem,2vw,1.25rem)] leading-relaxed text-accent">
                {victoryUi.tie ? 'KOALITIONSVERHANDLUNGEN!' : 'SIEGER!'}
              </div>
              <div className="mt-1 text-sm font-semibold text-ink sm:text-lg">
                {victoryUi.winnerNames}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {!canvasReady && !finishedVisual && (
        <div className="absolute inset-0 grid place-items-center text-sm text-muted">
          Die Arena wird aufgebaut …
        </div>
      )}

      {/* Kommentator + Steuerleiste als Overlay am unteren Rand */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-30 flex flex-col gap-1.5 px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-1 sm:gap-2 sm:px-3 sm:pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        {commentaryLine && (
          <div className="flex justify-center" role="status" aria-live="polite">
            <div className="max-w-[min(94%,48rem)] rounded-2xl border border-white/15 bg-[#060b1b]/90 px-3 py-1.5 text-center text-[0.72rem] font-semibold leading-snug text-ink backdrop-blur-sm sm:px-4 sm:py-2 sm:text-sm md:text-base">
              <span className="mr-2 font-arcade text-[0.48rem] tracking-wide text-accent sm:text-[0.56rem]">
                KOMMENTATOR
              </span>
              {commentaryLine}
            </div>
          </div>
        )}
        {controls && (
          <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-1.5 sm:justify-end sm:gap-2">
            <button
              type="button"
              onClick={toggleSound}
              aria-pressed={soundOn}
              aria-label={soundOn ? 'Ton ausschalten' : 'Ton einschalten'}
              className={ctrlBtn}
            >
              <span aria-hidden="true">{soundOn ? '🔊' : '🔇'}</span>
              Ton {soundOn ? 'an' : 'aus'}
            </button>
            <button
              type="button"
              onClick={() => setSpeed((s) => (s === 1 ? 2 : 1))}
              aria-pressed={speed === 2}
              aria-label={speed === 2 ? 'Normale Geschwindigkeit' : 'Doppelte Geschwindigkeit'}
              className={ctrlBtn}
            >
              Tempo {speed === 2 ? '×2' : '×1'}
            </button>
            <button
              type="button"
              onClick={toggleFullscreen}
              aria-pressed={isFullscreen}
              aria-label={isFullscreen ? 'Vollbild beenden' : 'Vollbild aktivieren'}
              className={ctrlBtn}
            >
              <span aria-hidden="true">{isFullscreen ? '⤡' : '⤢'}</span>
              {isFullscreen ? 'Vollbild aus' : 'Vollbild'}
            </button>
            <button
              type="button"
              onClick={skip}
              className={cx(
                ctrlBtn,
                'border-accent/60 text-accent hover:bg-accent/15 hover:text-accent',
              )}
            >
              Wahlkampf überspringen
            </button>
          </div>
        )}
      </div>

      {/* dezenter Arcade-Scanline-Rahmen */}
      <div
        aria-hidden="true"
        className={cx(
          'pointer-events-none absolute inset-0 z-10 shadow-[inset_0_0_80px_rgba(3,6,16,0.65)]',
          !fullscreen && 'rounded-[var(--radius-card)]',
        )}
      />
    </div>
  );

  if (fullscreen && typeof document !== 'undefined') {
    return createPortal(stageContent, document.body);
  }
  return stageContent;
}
