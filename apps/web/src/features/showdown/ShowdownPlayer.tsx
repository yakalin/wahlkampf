import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { motion } from 'motion/react';
import type { ShowdownEvent, ShowdownScript } from '@wk/game-logic';
import { createArena, type ArenaController, type ResolvedFighter } from './Arena';
import type { ShowdownSfx } from './sfx';
import { Button, cx } from '../../ui';

interface ShowdownPlayerProps {
  script: ShowdownScript;
  fighters: ResolvedFighter[];
  sfx: ShowdownSfx;
  soundOn: boolean;
  onToggleSound: () => void;
  onFinish: () => void;
}

interface RoundBanner {
  round: number;
  topicTitle: string;
}

/** Dunkle Comic-Tokens für die 2D-Fallback-Arena (unabhängig vom Seitenthema). */
const ARENA_TOKENS = {
  '--color-bg': '#17120d',
  '--color-bg-2': '#241c12',
  '--color-surface': '#201910',
  '--color-surface-2': '#30261a',
  '--color-line': 'rgb(255 246 224 / 0.26)',
  '--color-ink': '#fff6e0',
  '--color-muted': '#e6d9bf',
  '--color-accent': '#ffd43b',
  '--color-accent-ink': '#1a140e',
} as CSSProperties;

const BASE_DURATION: Record<ShowdownEvent['type'], number> = {
  intro: 1500,
  round: 1250,
  attack: 1350,
  tie: 1600,
  finale: 1600,
  ko: 1250,
  victory: 2100,
  commentary: 1150,
};

export function ShowdownPlayer({
  script,
  fighters,
  sfx,
  soundOn,
  onToggleSound,
  onFinish,
}: ShowdownPlayerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef<ArenaController | null>(null);
  const timersRef = useRef<number[]>([]);
  const finishedRef = useRef(false);
  const speedRef = useRef(1);
  const [ready, setReady] = useState(false);
  const [arenaError, setArenaError] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [banner, setBanner] = useState<RoundBanner | null>(null);
  const [commentary, setCommentary] = useState<string | null>(null);

  useEffect(() => {
    speedRef.current = speed;
  }, [speed]);

  const clearTimers = () => {
    for (const t of timersRef.current) window.clearTimeout(t);
    timersRef.current = [];
  };

  /* Arena initialisieren + sauber zerstören */
  useEffect(() => {
    let cancelled = false;
    let controller: ArenaController | null = null;
    const el = containerRef.current;
    if (!el) return;
    setReady(false);
    setArenaError(false);
    createArena(el, fighters)
      .then((c) => {
        if (cancelled) {
          c.destroy();
          return;
        }
        controller = c;
        controllerRef.current = c;
        setReady(true);
      })
      .catch(() => {
        if (!cancelled) setArenaError(true);
      });
    return () => {
      cancelled = true;
      controller?.destroy();
      if (controllerRef.current === controller) controllerRef.current = null;
    };
  }, [fighters]);

  /* Abspiel-Timeline */
  useEffect(() => {
    if (!ready) return;
    const controller = controllerRef.current;
    if (!controller) return;

    let cancelled = false;
    finishedRef.current = false;

    const queue = (fn: () => void, ms: number) => {
      const id = window.setTimeout(() => {
        if (!cancelled && !finishedRef.current) fn();
      }, ms);
      timersRef.current.push(id);
    };

    const initialHp: Record<string, number> = {};
    for (const id of script.introOrder) initialHp[id] = 100;
    controller.setHp(initialHp);

    let index = 0;

    const scheduleNext = () => {
      if (cancelled || finishedRef.current) return;
      const ev = script.events[index++];
      if (!ev) {
        finishedRef.current = true;
        clearTimers();
        onFinish();
        return;
      }

      let duration = BASE_DURATION[ev.type];
      switch (ev.type) {
        case 'intro': {
          controller.setHp(initialHp);
          sfx.bell();
          setCommentary(ev.text);
          sfx.speak(ev.text);
          break;
        }
        case 'round': {
          controller.playRound({
            round: ev.round,
            topicTitle: ev.topicTitle,
            topicValues: ev.topicValues,
            overall: ev.overall,
          });
          setBanner({ round: ev.round, topicTitle: ev.topicTitle });
          setCommentary(ev.text);
          sfx.speak(`Runde ${ev.round}. ${ev.topicTitle}.`);
          break;
        }
        case 'attack': {
          controller.attack(ev.attackerId, ev.defenderId, ev.damage, ev.hpAfter, ev.move);
          sfx.hit(Math.min(1.4, 0.8 + ev.damage / 30));
          setCommentary(ev.text);
          sfx.speak(ev.text);
          break;
        }
        case 'tie': {
          controller.tie(ev.fighterIds, ev.text);
          sfx.tick();
          setCommentary(ev.text);
          sfx.speak(ev.text);
          duration = ev.round === undefined ? 1750 : 1450;
          break;
        }
        case 'finale': {
          controller.finale(ev.hpAfter);
          sfx.bell();
          setCommentary(ev.text);
          sfx.speak(ev.text);
          break;
        }
        case 'ko': {
          controller.ko(ev.fighterId, ev.hpAfter);
          sfx.ko();
          setCommentary(ev.text);
          sfx.speak(ev.text);
          break;
        }
        case 'victory': {
          controller.victory(ev.winnerIds);
          sfx.cheer();
          setCommentary(ev.text);
          sfx.speak(ev.text);
          duration = ev.winnerIds.length > 1 ? 2350 : 2100;
          break;
        }
        case 'commentary': {
          setCommentary(ev.text);
          if (ev.text === 'Wahlkampf beendet!') sfx.speak(ev.text);
          duration = 1050;
          break;
        }
      }

      const wait = Math.max(180, duration / speedRef.current);
      queue(scheduleNext, wait);
    };

    scheduleNext();

    return () => {
      cancelled = true;
      clearTimers();
      sfx.stopSpeech();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, script]);

  const skip = () => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    clearTimers();
    sfx.stopSpeech();
    onFinish();
  };

  return (
    <div className="space-y-3">
      <div
        className="relative aspect-video max-h-[68dvh] w-full overflow-hidden rounded-[var(--radius-card)] bg-[#0a1022] ring-1 ring-line"
        role="region"
        aria-label="Wahlkampf-Arena"
      data-dark-scope=""
        style={ARENA_TOKENS}
      >
        <div ref={containerRef} className="absolute inset-0" aria-hidden="true" />

        {!ready && !arenaError && (
          <div className="absolute inset-0 grid place-items-center text-sm text-muted">
            Die Arena wird aufgebaut …
          </div>
        )}

        {arenaError && (
          <div className="absolute inset-0 grid place-items-center p-6 text-center">
            <div className="max-w-md space-y-3">
              <p className="font-semibold text-ink">
                Die Animations-Arena konnte in diesem Browser nicht gestartet werden.
              </p>
              <p className="text-sm text-muted">
                Kein Problem: Die Ergebnis-Tafel zeigt alle Werte auch ohne Animation.
              </p>
              <Button onClick={skip}>Zur Ergebnis-Tafel</Button>
            </div>
          </div>
        )}

        {/* Große Arcade-Einblendung zur Runde */}
        {banner && !arenaError && (
          <motion.div
            key={banner.round}
            initial={{ opacity: 0, scale: 0.88, y: -6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.22 }}
            className="pointer-events-none absolute inset-x-0 top-[13%] z-10 flex justify-center px-3"
          >
            <div className="rounded-xl bg-bg/75 px-4 py-2 text-center font-arcade text-[clamp(0.55rem,1.55vw,1.05rem)] leading-relaxed text-accent shadow-[0_0_30px_-8px_var(--color-accent)] ring-1 ring-accent/40">
              ROUND {banner.round} – {banner.topicTitle.toUpperCase()}
            </div>
          </motion.div>
        )}

        {/* Kommentator-Sprechblase */}
        {commentary && !arenaError && (
          <div
            className="pointer-events-none absolute inset-x-0 bottom-[3%] z-10 flex justify-center px-3"
            role="status"
            aria-live="polite"
          >
            <div className="max-w-[min(92%,44rem)] rounded-2xl bg-bg/90 px-4 py-2.5 text-center text-sm font-semibold text-ink ring-1 ring-line backdrop-blur-sm sm:text-base">
              <span className="mr-2 font-arcade text-[0.6rem] tracking-wide text-accent">KOMMENTATOR</span>
              {commentary}
            </div>
          </div>
        )}
      </div>

      {/* Steuerung */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            onClick={onToggleSound}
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
        <Button variant="ghost" onClick={skip} className={cx('underline-offset-4 hover:underline')}>
          Wahlkampf überspringen
        </Button>
      </div>
    </div>
  );
}
