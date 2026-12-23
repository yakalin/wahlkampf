import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { Link } from 'react-router';
import { motion, useMotionValue, useReducedMotion, useSpring, useTransform } from 'motion/react';
import { useContent } from '../lib/content';
import { useSolo } from '../lib/soloStore';
import { Button, ButtonLink, Page, ProgressBar } from '../ui';
import { PlenaryDome } from '../features/hall/PlenaryDome';
import { TopicDoor } from '../features/hall/TopicDoor';
import {
  completedCount,
  formatDate,
  getNextSuggestion,
  getTourTopics,
} from '../features/hall/tour';
import { topicGlyph } from '../features/hall/topicIcon';

export default function Hall() {
  const { bundle } = useContent();
  const completedTopics = useSolo((s) => s.completedTopics);
  const tourOrder = useSolo((s) => s.tourOrder);
  const reset = useSolo((s) => s.reset);
  const reduced = useReducedMotion() ?? false;

  const [confirming, setConfirming] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const wasConfirming = useRef(false);

  const ordered = useMemo(() => getTourTopics(bundle, tourOrder), [bundle, tourOrder]);
  const doneCount = completedCount(bundle, completedTopics);
  const total = bundle.topics.length;
  const allDone = total > 0 && doneCount >= total;
  const completedSet = useMemo(() => new Set(completedTopics), [completedTopics]);
  const suggestion = useMemo(
    () => getNextSuggestion(bundle, ordered, completedTopics),
    [bundle, ordered, completedTopics],
  );

  // Dezente Parallax-Ebene für die Kuppel im Hintergrund
  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const springX = useSpring(mx, { stiffness: 60, damping: 20, mass: 0.6 });
  const springY = useSpring(my, { stiffness: 60, damping: 20, mass: 0.6 });
  const bgX = useTransform(springX, [-1, 1], [-18, 18]);
  const bgY = useTransform(springY, [-1, 1], [-10, 10]);

  useEffect(() => {
    if (reduced) {
      mx.set(0);
      my.set(0);
    }
  }, [reduced, mx, my]);

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (reduced) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    mx.set(((e.clientX - rect.left) / rect.width) * 2 - 1);
    my.set(((e.clientY - rect.top) / rect.height) * 2 - 1);
  };

  const handlePointerLeave = () => {
    mx.set(0);
    my.set(0);
  };

  // Fokusführung für den Bestätigungsdialog
  useEffect(() => {
    if (confirming) {
      wasConfirming.current = true;
      const onKey = (e: KeyboardEvent) => {
        if (e.key === 'Escape') setConfirming(false);
      };
      window.addEventListener('keydown', onKey);
      return () => window.removeEventListener('keydown', onKey);
    }
    if (wasConfirming.current) {
      wasConfirming.current = false;
      triggerRef.current?.focus();
    }
  }, [confirming]);

  return (
    <Page wide className="pb-16">
      <div
        className="relative isolate"
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
      >
        {/* Kuppel-Parallax im Hintergrund */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 -top-32 -z-10 flex justify-center opacity-[0.16]"
        >
          <motion.div className="w-[min(940px,130vw)]" style={{ x: bgX, y: bgY }}>
            <PlenaryDome />
          </motion.div>
        </div>

        {/* Kopfbereich */}
        <header className="pt-4 sm:pt-8">
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-accent">Eingangshalle</p>
          <h1 className="mt-2 max-w-2xl font-display text-4xl font-semibold leading-[1.05] tracking-tight text-ink sm:text-5xl">
            Wähle deinen Themenraum.
          </h1>
          <p className="mt-3 max-w-2xl leading-relaxed text-muted">
            Jede Tür führt dich durch eine kurze filmische Einführung, Wissensfragen und Thesen zu
            einem Politikfeld. Du kannst die Reihenfolge frei wählen.
          </p>
        </header>

        {/* Fortschritt */}
        <div className="mt-6 flex flex-col gap-4 rounded-[var(--radius-card)] bg-surface p-4 ring-1 ring-line backdrop-blur-md sm:flex-row sm:items-center sm:justify-between sm:gap-8 sm:p-5">
          <div className="sm:flex-1">
            <ProgressBar value={doneCount} max={total} label="Abgeschlossene Themenräume" />
          </div>
          {suggestion && !allDone ? (
            <p className="flex items-center gap-2 text-sm text-muted">
              <span
                aria-hidden="true"
                className="h-2 w-2 shrink-0 rounded-full"
                style={{
                  background: suggestion.color,
                  boxShadow: `0 0 10px ${suggestion.color}`,
                }}
              />
              <span>
                Vorschlag:{' '}
                <span className="font-semibold text-ink">
                  {topicGlyph(suggestion.icon)} {suggestion.title}
                </span>
              </span>
            </p>
          ) : allDone ? (
            <p className="text-sm font-semibold text-ink">Alle Räume abgeschlossen ✓</p>
          ) : (
            <p className="text-sm text-muted">Noch kein Raum abgeschlossen.</p>
          )}
        </div>

        {/* Alle Räume fertig */}
        {allDone && (
          <div className="mt-6 rounded-[var(--radius-card)] bg-accent/10 p-5 ring-1 ring-accent/35 sm:flex sm:items-center sm:justify-between sm:gap-6">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-accent">
                Rundgang vollständig
              </p>
              <p className="mt-1.5 text-ink">
                Du hast alle Themenräume besucht. Jetzt kannst du deine Übereinstimmung mit den
                Parteien ansehen – getrennt nach Programm und Abstimmungsverhalten.
              </p>
            </div>
            <div className="mt-4 flex shrink-0 flex-wrap gap-3 sm:mt-0">
              <ButtonLink to="/ergebnis" size="lg">
                Zur Auswertung <span aria-hidden="true">→</span>
              </ButtonLink>
              <ButtonLink to="/showdown" variant="secondary" size="lg">
                Zum Showdown
              </ButtonLink>
            </div>
          </div>
        )}

        {/* Türen */}
        <section aria-label="Themenräume" className="mt-8">
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {ordered.map((t, i) => (
              <TopicDoor
                key={t.id}
                topic={t}
                index={i}
                completed={completedSet.has(t.id)}
                suggested={suggestion?.id === t.id}
              />
            ))}
          </div>
        </section>

        {/* Lokale Daten löschen */}
        <div className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-line pt-6 text-sm text-muted">
          <p className="max-w-xl">
            Deine Antworten, Quizpunkte und Gewichtungen werden ausschließlich lokal in diesem
            Browser gespeichert und nie an einen Server übertragen.
          </p>
          <button
            ref={triggerRef}
            type="button"
            onClick={() => setConfirming(true)}
            className="inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold text-muted ring-1 ring-line transition hover:bg-white/5 hover:text-ink"
          >
            Daten löschen
          </button>
        </div>

        <p className="mt-4 text-xs text-muted">
          Keine Wahlempfehlung. Stand der Inhalte:{' '}
          <time dateTime={bundle.pack.updated}>{formatDate(bundle.pack.updated)}</time> ·{' '}
          <Link to="/methodik" className="underline underline-offset-2 hover:text-ink">
            Methodik
          </Link>
        </p>
      </div>

      {/* Bestätigungsdialog */}
      {confirming && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4 backdrop-blur-sm"
          onClick={() => setConfirming(false)}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="reset-title"
            aria-describedby="reset-desc"
            className="w-full max-w-md rounded-[var(--radius-card)] bg-bg-2 p-6 shadow-2xl ring-1 ring-line"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="reset-title" className="font-display text-2xl font-semibold text-ink">
              Alle Daten löschen?
            </h2>
            <p id="reset-desc" className="mt-2 text-sm leading-relaxed text-muted">
              Dabei werden deine Antworten, Quizpunkte, Gewichtungen und abgeschlossenen Räume von
              diesem Gerät entfernt. Das lässt sich nicht rückgängig machen.
            </p>
            <div className="mt-6 flex flex-wrap justify-end gap-3">
              <Button type="button" variant="secondary" autoFocus onClick={() => setConfirming(false)}>
                Abbrechen
              </Button>
              <Button
                type="button"
                onClick={() => {
                  reset();
                  setConfirming(false);
                }}
                style={{ background: 'var(--color-ans-m2)', color: '#1a0505' }}
              >
                Ja, alles löschen
              </Button>
            </div>
          </div>
        </div>
      )}
    </Page>
  );
}
