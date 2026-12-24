import { useMemo, type CSSProperties } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import type { Topic } from '@wk/content-schema';
import { cx } from '../../ui';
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
      className="relative overflow-hidden rounded-[2rem] bg-bg-2/80 p-6 text-center ring-1 ring-line backdrop-blur-md sm:p-10"
    >
      {/* Dezentes Konfetti aus kleinen Wahlzetteln */}
      {!reduced && (
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
          {ballots.map((b, i) => {
            const bg = b.tone === 0 ? '#f3f5fa' : b.tone === 1 ? 'var(--topic)' : 'var(--color-accent)';
            return (
              <motion.span
                key={i}
                className="absolute top-[-24px] block h-4 w-3 rounded-[2px] shadow-sm"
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
      )}

      <div className="relative z-10">
        <motion.div
          initial={reduced ? false : { scale: 0.4, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 220, damping: 14, delay: 0.05 }}
          className="mx-auto grid h-20 w-20 place-items-center rounded-full text-4xl text-[#0b1020] shadow-[0_0_50px_-8px_var(--topic)]"
          style={{ background: 'var(--topic)' }}
          aria-hidden="true"
        >
          ✓
        </motion.div>

        <p className="mt-5 text-xs font-bold uppercase tracking-[0.22em] text-[var(--topic)]">
          Raum abgeschlossen
        </p>
        <h2 className="mt-2 font-display text-3xl font-semibold leading-tight text-ink sm:text-4xl">
          <span aria-hidden="true" className="mr-2">
            {topicGlyph(topic.icon)}
          </span>
          {topic.title}
        </h2>
        <p className="mx-auto mt-3 max-w-lg leading-relaxed text-muted">
          Du hast die Einführung, die Wissensfragen und die Thesen zu diesem Thema abgeschlossen.
          Deine Antworten bleiben lokal auf diesem Gerät gespeichert.
        </p>

        {nextTopic && (
          <div className="mx-auto mt-8 max-w-md rounded-2xl bg-bg-2/70 p-5 ring-1 ring-line">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted">
              Empfohlener nächster Raum
            </p>
            <p className="mt-1.5 font-display text-xl font-semibold text-ink">
              <span aria-hidden="true" className="mr-1.5">
                {topicGlyph(nextTopic.icon)}
              </span>
              {nextTopic.title}
            </p>
            <TravelLink
              to={`/raum/${nextTopic.id}`}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-full px-6 py-3.5 text-base font-bold text-[#0b1020] shadow-[0_0_30px_-8px_var(--topic)] transition hover:brightness-110 active:scale-[0.98]"
              style={{ background: 'var(--topic)' }}
            >
              Weiter zu „{nextTopic.title}“ <span aria-hidden="true">→</span>
            </TravelLink>
          </div>
        )}

        {allDone && (
          <div className="mx-auto mt-8 max-w-md rounded-2xl bg-bg-2/70 p-5 ring-1 ring-line">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted">
              Alle Themenräume abgeschlossen
            </p>
            <p className="mt-1.5 font-display text-xl font-semibold text-ink">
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

        <div className={cx('mt-6 flex flex-wrap items-center justify-center gap-3')}>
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
              className="inline-flex items-center justify-center gap-2 rounded-full bg-bg-2/70 px-5 py-3 text-sm font-semibold text-ink ring-1 ring-line transition hover:bg-surface-2"
            >
              Im Plenarsaal ansehen
            </TravelLink>
          )}
        </div>
      </div>
    </section>
  );
}
