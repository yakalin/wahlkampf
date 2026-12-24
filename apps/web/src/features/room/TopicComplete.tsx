import { useMemo, type CSSProperties } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import type { Topic } from '@wk/content-schema';
import { useSolo } from '../../lib/soloStore';
import { topicGlyph } from '../hall/topicIcon';
import { TravelButtonLink, TravelLink } from '../world3d/TravelLink';

interface Ballot {
  left: number;
  delay: number;
  duration: number;
  rotate: number;
  drift: number;
  tone: 0 | 1 | 2;
}

export function TopicComplete({
  topic,
  nextTopic,
  allDone,
}: {
  topic: Topic;
  nextTopic: Topic | undefined;
  allDone: boolean;
}) {
  const reduced = useReducedMotion() ?? false;
  const style = { '--topic': topic.color } as CSSProperties;
  const answers = useSolo((s) => s.answers);
  const answeredCount = useMemo(
    () => Object.values(answers).filter((v) => v !== null && v !== undefined).length,
    [answers],
  );

  const ballots = useMemo<Ballot[]>(
    () =>
      Array.from({ length: 16 }, (_, i) => ({
        left: (i * 37 + 9) % 96,
        delay: (i % 6) * 0.2,
        duration: 2.6 + ((i * 7) % 5) * 0.3,
        rotate: ((i * 53) % 140) - 70,
        drift: ((i % 5) - 2) * 28,
        tone: (i % 3) as 0 | 1 | 2,
      })),
    [],
  );

  return (
    <section
      style={style}
      className="wk-card relative overflow-hidden rounded-[1.75rem] p-5 text-center sm:p-10"
    >
      {/* Deko: Punktraster + Konfetti aus kleinen Wahlzetteln */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="wk-halftone absolute -right-12 -top-12 h-60 w-60 opacity-60" />
        <div className="wk-halftone absolute -bottom-14 -left-12 h-56 w-56 opacity-40" />
        {!reduced &&
          ballots.map((b, i) => {
            const bg =
              b.tone === 0
                ? 'var(--color-pop-yellow)'
                : b.tone === 1
                  ? 'var(--color-pop-cyan)'
                  : 'var(--color-pop-magenta)';
            return (
              <motion.span
                key={i}
                className="absolute top-[-24px] block h-4 w-3 rounded-[2px] border border-ink shadow-sm"
                style={{ left: `${b.left}%`, background: bg }}
                initial={{ y: 0, x: 0, opacity: 0, rotate: 0 }}
                animate={{
                  y: [0, 430],
                  x: [0, b.drift],
                  opacity: [0, 0.9, 0.9, 0],
                  rotate: [0, b.rotate],
                }}
                transition={{
                  duration: b.duration,
                  delay: b.delay,
                  ease: 'easeOut',
                  repeat: Infinity,
                  repeatDelay: 4.5,
                }}
              >
                <span className="absolute inset-x-[3px] top-[4px] block h-px bg-black/30" />
                <span className="absolute inset-x-[3px] top-[7px] block h-px bg-black/30" />
                <span className="absolute inset-x-[3px] top-[10px] block h-px bg-black/30" />
              </motion.span>
            );
          })}
      </div>

      <div className="relative z-10">
        <motion.div
          initial={reduced ? false : { scale: 0.4, opacity: 0, rotate: -12 }}
          animate={{ scale: 1, opacity: 1, rotate: -3 }}
          transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 220, damping: 14, delay: 0.05 }}
          className="wk-burst mx-auto h-36 w-44 text-center font-display text-2xl leading-[0.95] text-ink sm:text-3xl"
          aria-hidden="true"
        >
          <span className="flex flex-col items-center">
            <span>RAUM</span>
            <span>GESCHAFFT!</span>
          </span>
        </motion.div>

        <p className="mt-5 text-xs font-bold uppercase tracking-[0.22em] text-muted">
          Raum abgeschlossen
        </p>
        <h2 className="mt-2 font-display text-3xl leading-tight text-ink sm:text-4xl">
          <span aria-hidden="true" className="mr-2">
            {topicGlyph(topic.icon)}
          </span>
          {topic.title}
        </h2>
        <p className="mx-auto mt-3 max-w-lg font-medium leading-relaxed text-muted">
          Du hast die Einführung, die Wissensfragen und die Thesen zu diesem Thema abgeschlossen.
          Deine Antworten bleiben lokal auf diesem Gerät gespeichert.
        </p>

        {nextTopic && (
          <div className="mx-auto mt-8 max-w-md rounded-xl border-[3px] border-ink bg-[#fff8e0] p-5 shadow-[4px_4px_0_0_#1a140e]">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-muted">
              Empfohlener nächster Raum
            </p>
            <p className="mt-1.5 font-display text-xl text-ink">
              <span aria-hidden="true" className="mr-1.5">
                {topicGlyph(nextTopic.icon)}
              </span>
              {nextTopic.title}
            </p>
            <TravelLink
              to={`/raum/${nextTopic.id}`}
              className="wk-btn wk-btn-primary mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl px-6 py-3.5 text-base"
            >
              Weiter zu „{nextTopic.title}“ <span aria-hidden="true">→</span>
            </TravelLink>
          </div>
        )}

        {allDone && (
          <div className="mx-auto mt-8 max-w-md rounded-xl border-[3px] border-ink bg-[#fff8e0] p-5 shadow-[4px_4px_0_0_#1a140e]">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-muted">
              Alle Themenräume abgeschlossen
            </p>
            <p className="mt-1.5 font-display text-xl text-ink">
              Dein Rundgang ist vollständig.
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-3">
              <TravelButtonLink to="/plenarsaal" size="lg">
                Auf in den Plenarsaal <span aria-hidden="true">→</span>
              </TravelButtonLink>
              <TravelButtonLink to="/ergebnis" variant="secondary" size="lg">
                Zur Auswertung
              </TravelButtonLink>
            </div>
          </div>
        )}

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <TravelButtonLink
            to="/tour"
            variant={nextTopic || allDone ? 'secondary' : 'primary'}
            size="lg"
          >
            <span aria-hidden="true">←</span> Zurück in die Halle
          </TravelButtonLink>
          {answeredCount >= 3 && (
            <TravelLink
              to={`/ergebnis?scope=${topic.id}`}
              className="wk-btn wk-btn-secondary inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm"
            >
              Im Plenarsaal ansehen
            </TravelLink>
          )}
        </div>
      </div>
    </section>
  );
}
