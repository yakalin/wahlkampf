import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { AnimatePresence, motion } from 'motion/react';
import * as THREE from 'three';
import {
  formatPercent,
  type ShowdownEvent,
  type ShowdownScript,
} from '@wk/game-logic';
import { ShowdownSfx } from '../showdown/sfx';
import { Button, cx } from '../../ui';
import type { StageQuality } from './resolve';
import { hashString, type StagedFighter } from './resolve';
import { ShowdownWorld } from './stage';
import { StageScene } from './StageScene';

export interface Showdown3DPlayerProps {
  script: ShowdownScript;
  fighters: StagedFighter[];
  seed: string;
  quality: StageQuality;
  sound: boolean;
  controls: boolean;
  className?: string;
  onFinished: () => void;
}

interface BannerState {
  round: number | null;
  topicTitle: string;
  topicValues?: Record<string, number | null>;
}

const ATTACK_DURATION = 2.15;
const ATTACK_DURATION_HEAVY = 2.4;

function isDarkColor(hex: string): boolean {
  const m = /^#([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return false;
  const n = parseInt(m[1]!, 16);
  const r = (n >> 16) & 0xff;
  const g = (n >> 8) & 0xff;
  const b = n & 0xff;
  return 0.299 * r + 0.587 * g + 0.114 * b < 70;
}

function durationForEvent(ev: ShowdownEvent, index: number, script: ShowdownScript): number {
  switch (ev.type) {
    case 'intro':
      return 2.0 + script.introOrder.length * 0.32;
    case 'round':
      return 1.75;
    case 'attack':
      return ev.move === 'body_slam' || ev.move === 'spin_kick'
        ? ATTACK_DURATION_HEAVY
        : ATTACK_DURATION;
    case 'tie':
      return 1.85;
    case 'finale':
      return 1.7;
    case 'ko':
      return 1.8;
    case 'victory':
      return 3.4;
    case 'commentary':
      return index === script.events.length - 1 ? 1.05 : 1.15;
    default:
      return 1.4;
  }
}

export function Showdown3DPlayer({
  script,
  fighters,
  seed,
  quality,
  sound,
  controls,
  className,
  onFinished,
}: Showdown3DPlayerProps) {
  const fighterById = useMemo(() => new Map(fighters.map((f) => [f.partyId, f])), [fighters]);
  const world = useMemo(() => new ShowdownWorld(fighters, seed), [fighters, seed]);
  const worldSeed = useMemo(() => hashString(seed), [seed]);

  const sfxRef = useRef<ShowdownSfx | null>(null);
  if (!sfxRef.current) sfxRef.current = new ShowdownSfx(sound);

  const [canvasReady, setCanvasReady] = useState(false);
  const [soundOn, setSoundOn] = useState(sound);
  const [speed, setSpeed] = useState(1);
  const speedRef = useRef(1);
  const [hp, setHp] = useState<Record<string, number>>(() =>
    Object.fromEntries(script.introOrder.map((id) => [id, 100])),
  );
  const [banner, setBanner] = useState<BannerState | null>(null);
  const [commentary, setCommentary] = useState<string | null>(null);
  const [introCards, setIntroCards] = useState<string[] | null>(null);
  const [champion, setChampion] = useState<string[] | null>(null);
  const [koName, setKoName] = useState<string | null>(null);
  const [finishedVisual, setFinishedVisual] = useState(false);
  const finishedRef = useRef(false);
  const onFinishedRef = useRef(onFinished);
  useEffect(() => {
    onFinishedRef.current = onFinished;
  }, [onFinished]);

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
    world.onImpact = (info) => {
      const s = sfxRef.current;
      if (!s) return;
      if (info.kind === 'ko') {
        s.ko();
        s.rustle(1.1);
        return;
      }
      const strength = Math.min(1.4, 0.8 + (info.damage ?? 0) / 30);
      if (info.move === 'kick' || info.move === 'spin_kick') {
        s.kick(strength);
        s.whoosh();
      } else if (info.move === 'body_slam') {
        s.slam();
      } else {
        s.hit(strength);
        s.whoosh();
      }
      if (info.reaction === 'knockdown') s.rustle(0.5);
    };
    return () => {
      world.onImpact = null;
    };
  }, [world]);

  useEffect(() => {
    speedRef.current = speed;
    world.setSpeed(speed);
  }, [speed, world]);

  /* ---------------- Timeline (rAF, geschwindigkeitsfest) ---------------- */

  useEffect(() => {
    if (!canvasReady) return;
    let cancelled = false;
    let raf = 0;
    let last = performance.now();
    let showTime = 0;
    let nextAt = 0;
    let eventIndex = 0;
    const events = script.events;
    const initialHp = Object.fromEntries(script.introOrder.map((id) => [id, 100])) as Record<
      string,
      number
    >;

    const finishOnce = () => {
      if (finishedRef.current) return;
      finishedRef.current = true;
      setFinishedVisual(true);
      onFinishedRef.current();
    };

    const applyEvent = (ev: ShowdownEvent, index: number, startAt: number): number => {
      const duration = durationForEvent(ev, index, script);
      const s = sfxRef.current;

      if (ev.type !== 'ko') setKoName(null);
      if (ev.type !== 'victory') setChampion(null);
      if (ev.type !== 'round' && ev.type !== 'finale') setBanner(null);
      if (ev.type !== 'intro') setIntroCards(null);

      switch (ev.type) {
        case 'intro': {
          world.setHp(initialHp);
          setHp(initialHp);
          world.playIntro(ev.order);
          setIntroCards(ev.order);
          s?.bell();
          setCommentary(ev.text);
          s?.speak(ev.text);
          break;
        }
        case 'round': {
          world.playRound();
          setBanner({
            round: ev.round,
            topicTitle: ev.topicTitle,
            topicValues: ev.topicValues,
          });
          s?.tick();
          setCommentary(ev.text);
          s?.speak(`Runde ${ev.round}. ${ev.topicTitle}.`);
          break;
        }
        case 'attack': {
          world.startAttack(ev.attackerId, ev.defenderId, ev.move, ev.reaction, ev.damage);
          setHp(ev.hpAfter);
          setCommentary(ev.text);
          s?.speak(ev.text);
          break;
        }
        case 'tie': {
          world.triggerTie(ev.fighterIds);
          s?.tick();
          setCommentary(ev.text);
          s?.speak(ev.text);
          break;
        }
        case 'finale': {
          world.triggerFinale();
          world.setHp(ev.hpAfter);
          setHp(ev.hpAfter);
          setBanner({ round: null, topicTitle: 'FINALE' });
          s?.bell();
          setCommentary(ev.text);
          s?.speak(ev.text);
          break;
        }
        case 'ko': {
          world.triggerKo(ev.fighterId, ev.koStyle);
          setHp(ev.hpAfter);
          setKoName(fighterById.get(ev.fighterId)?.short ?? ev.fighterId);
          setCommentary(ev.text);
          s?.speak(ev.text);
          break;
        }
        case 'victory': {
          world.triggerVictory(ev.winnerIds);
          setChampion(ev.winnerIds);
          s?.cheer();
          s?.rustle(1.3);
          setCommentary(ev.text);
          s?.speak(ev.text);
          break;
        }
        case 'commentary': {
          setCommentary(ev.text);
          if (ev.text === 'Wahlkampf beendet!') {
            world.triggerEnding();
            s?.speak(ev.text);
          }
          break;
        }
      }
      void startAt;
      return duration;
    };

    const tick = (now: number) => {
      if (cancelled) return;
      const dt = Math.min(0.12, Math.max(0, (now - last) / 1000));
      last = now;
      showTime += dt * speedRef.current;
      while (!finishedRef.current && showTime >= nextAt) {
        const ev = events[eventIndex];
        if (!ev) {
          finishOnce();
          break;
        }
        const duration = applyEvent(ev, eventIndex, nextAt);
        nextAt += duration;
        eventIndex++;
      }
      if (!finishedRef.current) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      sfxRef.current?.stopSpeech();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canvasReady, world, script]);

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

  const winnerNames = champion
    ? champion
        .map((id) => {
          const f = fighterById.get(id);
          if (!f) return id;
          return f.logoOnly ? f.partyName : f.name;
        })
        .join(' & ')
    : '';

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

        {/* Lebensbalken-HUD */}
        <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex flex-wrap items-start gap-1.5 p-2 sm:gap-2 sm:p-3">
          {script.introOrder.map((id) => {
            const f = fighterById.get(id);
            const value = hp[id] ?? 100;
            const pct = Math.max(0, Math.min(100, value));
            const rawColor = f?.color ?? '#f5c542';
            const isDark = isDarkColor(rawColor);
            const barColor = isDark ? '#cfd6e6' : rawColor;
            return (
              <div
                key={id}
                className="min-w-[5.5rem] flex-1 rounded-lg border border-white/15 bg-[#070b18]/80 px-1.5 py-1 backdrop-blur-sm sm:px-2"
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
                  <span className="font-arcade text-[0.45rem] text-muted tabular-nums sm:text-[0.5rem]">
                    {Math.round(pct)}
                  </span>
                </div>
                <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-black/55 ring-1 ring-white/10 sm:h-2">
                  <div
                    className="h-full rounded-full transition-[width] duration-300 ease-out"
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

        {/* Runden-Banner */}
        <AnimatePresence>
          {banner && (
            <motion.div
              key={`${banner.round ?? 'f'}-${banner.topicTitle}`}
              initial={{ opacity: 0, scale: 0.86, y: -8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ duration: 0.22 }}
              className="pointer-events-none absolute inset-x-0 top-[22%] z-20 flex justify-center px-3 sm:top-[20%]"
            >
              <div className="rounded-xl border border-accent/45 bg-[#060b1b]/80 px-4 py-2 text-center shadow-[0_0_34px_-8px_var(--color-accent)] backdrop-blur-sm">
                <div className="font-arcade text-[clamp(0.55rem,1.5vw,1rem)] leading-relaxed text-accent">
                  {banner.round === null
                    ? `${banner.topicTitle} – DIE GLOCKE LÄUTET!`
                    : `ROUND ${banner.round} – ${banner.topicTitle.toUpperCase()}`}
                </div>
                {banner.topicValues && (
                  <div className="mt-1.5 flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
                    {script.introOrder.map((id) => {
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
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Intro-Namenskarten */}
        {introCards && (
          <div className="pointer-events-none absolute left-2 top-16 z-20 flex w-[min(46%,15rem)] flex-col gap-1.5 sm:left-3 sm:top-[4.6rem] sm:gap-2">
            {introCards.map((id, i) => {
              const f = fighterById.get(id);
              const color = f?.color ?? '#f5c542';
              return (
                <motion.div
                  key={id}
                  initial={{ opacity: 0, x: -36, scale: 0.92 }}
                  animate={{ opacity: 1, x: 0, scale: 1 }}
                  transition={{ delay: 0.18 + i * 0.32, type: 'spring', stiffness: 320, damping: 22 }}
                  className="flex items-center gap-2 rounded-lg border-2 bg-[#070b18]/88 px-2 py-1.5 backdrop-blur-sm sm:px-2.5"
                  style={{
                    borderColor: color,
                    boxShadow: `0 0 18px -8px ${color}`,
                  }}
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
          {koName && (
            <motion.div
              key={koName}
              initial={{ opacity: 0, scale: 0.5, rotate: -6 }}
              animate={{ opacity: 1, scale: 1, rotate: -4 }}
              exit={{ opacity: 0, scale: 0.8 }}
              transition={{ type: 'spring', stiffness: 380, damping: 18 }}
              className="pointer-events-none absolute inset-0 z-20 grid place-items-center"
            >
              <div className="text-center">
                <div className="font-arcade text-[clamp(1.8rem,6vw,4rem)] text-accent drop-shadow-[0_4px_0_rgba(0,0,0,0.75)]">
                  K.O.!
                </div>
                <div className="mt-1 font-arcade text-[clamp(0.5rem,1.2vw,0.85rem)] text-ink/90">
                  {koName} AUSGEZÄHLT
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Sieger-Einblendung */}
        <AnimatePresence>
          {champion && (
            <motion.div
              initial={{ opacity: 0, y: -16, scale: 0.9 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0 }}
              transition={{ type: 'spring', stiffness: 240, damping: 20 }}
              className="pointer-events-none absolute inset-x-0 top-[20%] z-20 flex justify-center px-3"
            >
              <div className="rounded-2xl border border-accent/50 bg-[#060b1b]/82 px-5 py-3 text-center shadow-[0_0_44px_-10px_var(--color-accent)] backdrop-blur-sm">
                <div className="font-arcade text-[clamp(0.65rem,1.8vw,1.15rem)] leading-relaxed text-accent">
                  {champion.length > 1 ? 'KOALITIONSVERHANDLUNGEN!' : 'SIEGER!'}
                </div>
                <div className="mt-1.5 text-sm font-semibold text-ink sm:text-lg">{winnerNames}</div>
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
        {commentary && (
          <div
            className="pointer-events-none absolute inset-x-0 bottom-[3%] z-20 flex justify-center px-3"
            role="status"
            aria-live="polite"
          >
            <div className="max-w-[min(92%,46rem)] rounded-2xl border border-white/15 bg-[#060b1b]/90 px-4 py-2 text-center text-xs font-semibold text-ink backdrop-blur-sm sm:text-base">
              <span className="mr-2 font-arcade text-[0.55rem] tracking-wide text-accent sm:text-[0.6rem]">
                KOMMENTATOR
              </span>
              {commentary}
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
