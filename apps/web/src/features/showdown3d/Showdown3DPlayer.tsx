import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import { Button, cx } from '../../ui';
import type { StageQuality } from './resolve';
import { hashString, type StagedFighter } from './resolve';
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
  commentary?: Commentary | null;
  className?: string;
  onFinished: () => void;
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
  commentary,
  className,
  onFinished,
}: Showdown3DPlayerProps) {
  const fighterById = useMemo(() => new Map(fighters.map((f) => [f.partyId, f])), [fighters]);
  const timeline = useMemo(() => buildBrawlTimeline(script, { seed }), [script, seed]);
  const world = useMemo(() => new ShowdownWorld(fighters, seed, timeline), [fighters, seed, timeline]);
  const worldSeed = useMemo(() => hashString(seed), [seed]);
  const ids = timeline.introOrder;

  const sfxRef = useRef<ShowdownSfx | null>(null);
  if (!sfxRef.current) sfxRef.current = new ShowdownSfx(sound);

  const [canvasReady, setCanvasReady] = useState(false);
  const [soundOn, setSoundOn] = useState(sound);
  const [speed, setSpeed] = useState(1);
  const [hp, setHp] = useState<Record<string, number>>(() =>
    Object.fromEntries(ids.map((id) => [id, 100])),
  );
  const [banner, setBanner] = useState<BannerState | null>(null);
  const [koOverlay, setKoOverlay] = useState<KoOverlayState | null>(null);
  const [victoryUi, setVictoryUi] = useState<VictoryUiState | null>(null);
  const [showIntro, setShowIntro] = useState(true);
  const [commentaryLine, setCommentaryLine] = useState<string | null>(null);
  const [finishedVisual, setFinishedVisual] = useState(false);
  const finishedRef = useRef(false);
  const onFinishedRef = useRef(onFinished);
  useEffect(() => {
    onFinishedRef.current = onFinished;
  }, [onFinished]);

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
        case 'heart':
          sfx.heart();
          break;
        case 'triumph':
          sfx.cheer();
          sfx.rustle(1.0);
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
            if (ev.move === 'body_slam') sfx.slam();
            else if (ev.move === 'kick' || ev.move === 'spin_kick') sfx.kick(strength);
            else if (ev.big || ev.counter) sfx.heavyHit(strength);
            else sfx.hit(strength);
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

      const introNow = tMs < Math.min(timeline.introMs, 4300);
      if (introNow !== lastIntro) {
        lastIntro = introNow;
        setShowIntro(introNow);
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
  }, [world, timeline, ids, fighterById, nameOf, script, finishOnce]);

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

  return (
    <div className={cx('space-y-3', className)}>
      <div
        className="relative aspect-video max-h-[68dvh] w-full overflow-hidden rounded-[var(--radius-card)] bg-[#070d1f] ring-1 ring-line"
        role="region"
        aria-label="Showdown-Arena in 3D"
      >
        <div className="absolute inset-0" aria-hidden="true">
          <Canvas
            shadows={quality === 'high' ? 'percentage' : false}
            dpr={[1, 1.5]}
            camera={{ fov: 42, position: [0, 4.15, 11.25], near: 0.1, far: 90 }}
            gl={{ antialias: quality === 'high', powerPreference: 'high-performance', alpha: false }}
            onCreated={({ gl }) => {
              gl.setClearColor('#070d1f');
              gl.toneMapping = THREE.ACESFilmicToneMapping;
              gl.toneMappingExposure = 1.02;
              setCanvasReady(true);
            }}
          >
            <StageScene world={world} quality={quality} seed={worldSeed} />
          </Canvas>
        </div>

        {/* Lebensbalken-HUD – ausschließlich aus der Timeline (hpAt) */}
        <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex flex-wrap items-start gap-1.5 p-2 sm:gap-2 sm:p-3">
          {ids.map((id) => {
            const f = fighterById.get(id);
            const value = hp[id] ?? 100;
            const pct = Math.max(0, Math.min(100, value));
            const rawColor = f?.color ?? '#f5c542';
            const isDark = isDarkColor(rawColor);
            const barColor = isDark ? '#cfd6e6' : rawColor;
            const rounded = Math.round(pct);
            const ko = rounded <= 0;
            return (
              <div
                key={id}
                className={cx(
                  'min-w-[5.5rem] flex-1 rounded-lg border border-white/15 bg-[#070b18]/80 px-1.5 py-1 backdrop-blur-sm sm:px-2',
                  ko && 'opacity-60',
                )}
                style={{ boxShadow: `0 0 12px -6px ${rawColor}` }}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span
                    className="shrink-0 rounded px-1 py-0.5 font-arcade text-[0.46rem] leading-none sm:text-[0.52rem]"
                    style={{ background: rawColor, color: f?.textColor ?? '#ffffff' }}
                  >
                    {f?.short ?? id}
                  </span>
                  <span className="hidden truncate text-[0.62rem] font-semibold text-ink/90 sm:inline">
                    {(f?.logoOnly ? f.partyName : f?.name) ?? id}
                  </span>
                  <span
                    className={cx(
                      'font-arcade text-[0.45rem] tabular-nums sm:text-[0.5rem]',
                      ko ? 'text-red-300' : 'text-muted',
                    )}
                  >
                    {ko ? 'K.O.' : `${rounded}`}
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

        {/* Runden-Banner (pausiert den Kampf NICHT) */}
        <AnimatePresence>
          {banner && (
            <motion.div
              key={banner.key}
              initial={{ opacity: 0, scale: 0.9, y: -8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96 }}
              transition={{ duration: 0.25 }}
              className="pointer-events-none absolute inset-x-0 top-[20%] z-20 flex justify-center px-3"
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

        {/* Intro-Namenskarten */}
        {showIntro && !victoryUi && (
          <div className="pointer-events-none absolute left-2 top-16 z-20 flex w-[min(46%,15rem)] flex-col gap-1.5 sm:left-3 sm:top-[4.6rem] sm:gap-2">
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
              className="pointer-events-none absolute inset-0 z-20 grid place-items-center"
            >
              <div className="text-center">
                <div className="font-arcade text-[clamp(1.8rem,6vw,4rem)] text-accent drop-shadow-[0_4px_0_rgba(0,0,0,0.75)]">
                  K.O.!
                </div>
                <div className="mt-1 font-arcade text-[clamp(0.5rem,1.2vw,0.85rem)] text-ink/90">
                  {koOverlay.name} AUSGEZÄHLT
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
              className="pointer-events-none absolute inset-x-0 top-[14%] z-20 flex justify-center px-3"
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
            className="pointer-events-none absolute right-3 top-[27%] z-20 rounded-xl border border-pink-300/50 bg-[#1b0a19]/85 px-2.5 py-2 text-right shadow-[0_0_26px_-8px_#ff5d8f] backdrop-blur-sm sm:right-4 sm:top-20 sm:px-3"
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
              className="pointer-events-none absolute inset-x-0 top-[15%] z-20 flex justify-center px-3 sm:top-[13%]"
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

        {/* Kommentator-Sprechblase */}
        {commentaryLine && (
          <div
            className="pointer-events-none absolute inset-x-0 bottom-[3%] z-20 flex justify-center px-3"
            role="status"
            aria-live="polite"
          >
            <div className="max-w-[min(92%,46rem)] rounded-2xl border border-white/15 bg-[#060b1b]/90 px-4 py-2 text-center text-xs font-semibold text-ink backdrop-blur-sm sm:text-base">
              <span className="mr-2 font-arcade text-[0.55rem] tracking-wide text-accent sm:text-[0.6rem]">
                KOMMENTATOR
              </span>
              {commentaryLine}
            </div>
          </div>
        )}

        {/* dezenter Arcade-Scanline-Rahmen */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-10 rounded-[var(--radius-card)] shadow-[inset_0_0_80px_rgba(3,6,16,0.65)]"
        />
      </div>

      {controls && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              onClick={toggleSound}
              aria-pressed={soundOn}
              aria-label={soundOn ? 'Ton ausschalten' : 'Ton einschalten'}
            >
              <span aria-hidden="true">{soundOn ? '🔊' : '🔇'}</span>
              Ton {soundOn ? 'an' : 'aus'}
            </Button>
            <Button
              variant="secondary"
              onClick={() => setSpeed((s) => (s === 1 ? 2 : 1))}
              aria-pressed={speed === 2}
              aria-label={speed === 2 ? 'Normale Geschwindigkeit' : 'Doppelte Geschwindigkeit'}
            >
              Tempo {speed === 2 ? '×2' : '×1'}
            </Button>
          </div>
          <Button variant="ghost" onClick={skip} className="underline-offset-4 hover:underline">
            Showdown überspringen
          </Button>
        </div>
      )}
    </div>
  );
}
