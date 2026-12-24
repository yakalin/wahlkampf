import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { Link } from 'react-router';
import { motion, useMotionValue, useReducedMotion, useSpring, useTransform } from 'motion/react';
import { useContent } from '../lib/content';
import { useSolo } from '../lib/soloStore';
import { Button, Page, ProgressBar, cx } from '../ui';
import { PlenaryDome } from '../features/hall/PlenaryDome';
import { TopicDoor } from '../features/hall/TopicDoor';
import {
  completedCount,
  formatDate,
  getNextSuggestion,
  getTourTopics,
} from '../features/hall/tour';
import { topicGlyph } from '../features/hall/topicIcon';
import { useStation, useWorld } from '../features/world3d/store';
import { TravelButtonLink, TravelLink } from '../features/world3d/TravelLink';

export default function Hall() {
  useStation({ kind: 'hall' });

  const { bundle } = useContent();
  const completedTopics = useSolo((s) => s.completedTopics);
  const tourOrder = useSolo((s) => s.tourOrder);
  const reset = useSolo((s) => s.reset);
  const reduced = useReducedMotion() ?? false;
  const worldOn = useWorld((s) => s.enabled);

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

  // Dezente Parallax-Ebene für die Kuppel im 2D-Hintergrund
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

  const dialog = confirming && (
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
  );

  /* ---------------------------------------------------------------- */
  /* 3D-Modus: Overlay über der Halle (Türen in 3D klickbar + Liste)   */
  /* ---------------------------------------------------------------- */
  if (worldOn) {
    return (
      <div className="wk-overlay-root fixed inset-0 overflow-hidden">
        <div
          data-world-block
          className="pointer-events-auto absolute inset-x-4 top-[3.25rem] flex flex-wrap items-start justify-between gap-3 sm:inset-x-6 sm:top-[3.5rem]"
        >
          <div className="wk-glass rounded-2xl px-4 py-3 pt-4 ring-1 ring-line">
            <span aria-hidden="true" className="wk-tape mb-2.5 block h-1.5 w-14 rounded-[2px]" />
            <div className="flex items-center gap-3">
              <TravelLink to="/" className="font-display text-lg uppercase tracking-wide text-ink">
                Wahlkampf<span className="text-accent">.</span>
              </TravelLink>
              <span className="text-[0.62rem] font-bold uppercase tracking-[0.2em] text-accent">
                Eingangshalle
              </span>
            </div>
            <h1 className="mt-1 font-display text-xl font-normal uppercase leading-[0.98] tracking-wide text-ink sm:text-3xl">
              Wähle deinen Themenraum.
            </h1>
            <p className="mt-1.5 hidden max-w-md text-xs leading-relaxed text-ink/80 sm:block sm:text-sm">
              Klicke eine leuchtende Tür im Saal an – oder nutze die Liste unten (Tastatur &
              Screenreader).
            </p>
          </div>

          <div className="wk-glass min-w-[230px] rounded-2xl px-4 py-3 ring-1 ring-line">
            <ProgressBar value={doneCount} max={total} label="Abgeschlossene Themenräume" />
            {suggestion && !allDone ? (
              <p className="mt-2 flex items-center gap-2 text-xs text-ink/80">
                <span
                  aria-hidden="true"
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ background: suggestion.color, boxShadow: `0 0 10px ${suggestion.color}` }}
                />
                <span>
                  Vorschlag:{' '}
                  <span className="font-semibold text-ink">
                    {topicGlyph(suggestion.icon)} {suggestion.title}
                  </span>
                </span>
              </p>
            ) : allDone ? (
              <p className="mt-2 text-xs font-semibold text-accent">Alle Räume abgeschlossen ✓</p>
            ) : (
              <p className="mt-2 text-xs text-muted">Noch kein Raum abgeschlossen.</p>
            )}
            <div className="mt-2 flex items-center gap-2">
              <button
                ref={triggerRef}
                type="button"
                onClick={() => setConfirming(true)}
                className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[0.7rem] font-semibold text-muted ring-1 ring-line transition hover:bg-white/5 hover:text-ink"
              >
                Daten löschen
              </button>
              <Link
                to="/methodik"
                className="text-[0.7rem] text-muted underline-offset-2 hover:text-ink hover:underline"
              >
                Methodik
              </Link>
            </div>
          </div>
        </div>

        {allDone && (
          <div
            data-world-block
            className="pointer-events-auto absolute left-1/2 top-36 z-20 w-[min(92vw,760px)] -translate-x-1/2 sm:top-40"
          >
            <div className="wk-glass-strong flex flex-wrap items-center justify-between gap-3 rounded-2xl px-5 py-4 ring-1 ring-accent/50">
              <div>
                <p className="text-[0.66rem] font-bold uppercase tracking-[0.2em] text-accent">
                  Rundgang vollständig · Ring frei
                </p>
                <p className="mt-1 text-sm text-ink/90">
                  Alle Themenräume besucht – weiter in den Plenarsaal zum Wahlkampf.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <TravelButtonLink to="/plenarsaal" size="lg">
                  Weiter in den Plenarsaal <span aria-hidden="true">→</span>
                </TravelButtonLink>
                <TravelButtonLink to="/ergebnis" variant="secondary">
                  Zur Auswertung
                </TravelButtonLink>
              </div>
            </div>
          </div>
        )}

        {/* Zugängliche kompakte Liste (Tastatur/Screenreader) */}
        <div className="pointer-events-none absolute inset-x-4 bottom-14 z-10 sm:inset-x-6 sm:bottom-4">
          <nav
            data-world-block
            aria-label="Themenräume"
            className="pointer-events-auto wk-glass-strong mx-auto max-w-6xl rounded-2xl px-3 py-2.5 ring-1 ring-line"
          >
            <ul className="flex flex-wrap items-center justify-center gap-1.5">
              {ordered.map((t, i) => {
                const done = completedSet.has(t.id);
                const isSuggested = suggestion?.id === t.id && !done;
                const statusLabel = done ? 'abgeschlossen' : isSuggested ? 'als Nächstes vorgeschlagen' : 'offen';
                return (
                  <li key={t.id}>
                    <TravelLink
                      to={`/raum/${t.id}`}
                      aria-label={`${t.title} – ${statusLabel}`}
                      className={cx(
                        'group inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-[0.8rem] font-semibold transition',
                        done ? 'text-ink' : 'text-ink/85 hover:text-ink',
                        isSuggested ? 'ring-2 ring-accent/70' : 'ring-1 ring-white/12 hover:bg-white/10',
                      )}
                      style={
                        done
                          ? {
                              background: `color-mix(in srgb, ${t.color} 26%, rgba(20,17,13,0.78))`,
                              boxShadow: `0 0 22px -8px ${t.color}`,
                            }
                          : undefined
                      }
                    >
                      <span aria-hidden="true" className="text-sm leading-none">
                        {topicGlyph(t.icon)}
                      </span>
                      <span>{t.title}</span>
                      {done ? (
                        <span className="text-[0.7rem] text-accent" aria-hidden="true">
                          ✓
                        </span>
                      ) : (
                        <span className="text-[0.6rem] font-bold uppercase tracking-wider text-muted" aria-hidden="true">
                          {String(i + 1).padStart(2, '0')}
                        </span>
                      )}
                    </TravelLink>
                  </li>
                );
              })}
            </ul>
          </nav>
        </div>

        {dialog}
      </div>
    );
  }

  /* ---------------------------------------------------------------- */
  /* 2D-Fallback (klassische Seite)                                    */
  /* ---------------------------------------------------------------- */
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
          <p className="inline-flex items-center gap-2.5 text-[0.68rem] font-bold uppercase tracking-[0.22em] text-accent">
            <span aria-hidden="true" className="wk-tape h-3 w-6 rounded-[2px]" />
            Eingangshalle
          </p>
          <h1 className="mt-2 max-w-2xl font-display text-4xl font-normal uppercase leading-[0.96] tracking-wide text-ink sm:text-6xl">
            Wähle deinen Themenraum.
          </h1>
          <p className="mt-3 max-w-2xl leading-relaxed text-muted">
            Jede Tür führt dich durch eine kurze filmische Einführung, Wissensfragen und Thesen zu
            einem Politikfeld. Du kannst die Reihenfolge frei wählen.
          </p>
        </header>

        {/* Fortschritt */}
        <div className="mt-6 flex flex-col gap-4 rounded-[var(--radius-card)] wk-card p-4 sm:flex-row sm:items-center sm:justify-between sm:gap-8 sm:p-5">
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
          <div className="mt-6 rounded-[var(--radius-card)] wk-card p-5 ring-2 ring-accent/60 sm:flex sm:items-center sm:justify-between sm:gap-6">
            <div>
              <p className="text-[0.66rem] font-bold uppercase tracking-[0.2em] text-accent">
                Rundgang vollständig · Ring frei
              </p>
              <p className="mt-1.5 text-ink">
                Du hast alle Themenräume besucht. Im Plenarsaal wartet der Wahlkampf – danach geht es
                zur Auswertung.
              </p>
            </div>
            <div className="mt-4 flex shrink-0 flex-wrap gap-3 sm:mt-0">
              <TravelButtonLink to="/plenarsaal" size="lg">
                Weiter in den Plenarsaal <span aria-hidden="true">→</span>
              </TravelButtonLink>
              <TravelButtonLink to="/ergebnis" variant="secondary" size="lg">
                Zur Auswertung
              </TravelButtonLink>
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

      {dialog}
    </Page>
  );
}
