import { useCallback, useEffect, useRef, useState } from 'react';
import { Button, Page } from '../ui';
import { ConnectionBanner } from '../features/group-host/ConnectionBanner';
import { HostEnded } from '../features/group-host/HostEnded';
import { HostLobby } from '../features/group-host/HostLobby';
import { HostSetup } from '../features/group-host/HostSetup';
import { HostStage } from '../features/group-host/HostStage';
import { useHostStore } from '../features/group-host/hostStore';
import { useHostWorld } from '../features/group-host/useHostWorld';
import { hostIntroController } from '../features/group-host/introControl';
import { hostDiscussionController } from '../features/group-host/discussionControl';
import { useWorld } from '../features/world3d/store';
import { useSessionPlainLanguage } from '../lib/plainLanguage';
import { useContent } from '../lib/content';

export default function Host() {
  const init = useHostStore((s) => s.init);
  const code = useHostStore((s) => s.code);
  const session = useHostStore((s) => s.session);
  const aggregate = useHostStore((s) => s.aggregate);
  const booting = useHostStore((s) => s.booting);
  const acting = useHostStore((s) => s.acting);
  const ended = useHostStore((s) => s.ended);
  const error = useHostStore((s) => s.error);
  const initialized = useHostStore((s) => s.initialized);
  const advance = useHostStore((s) => s.advance);
  const end = useHostStore((s) => s.end);

  const [isFullscreen, setIsFullscreen] = useState(false);

  // Runde 10: 3D-Welt folgt der Session-Phase (Vorplatz → Räume → Plenarsaal)
  useHostWorld(session ?? null, aggregate);
  // Einfache Sprache: Session-Vorgabe gilt für Beamer und alle Handys
  useSessionPlainLanguage(session?.options.plainLanguage);
  const { plainLanguageAvailable } = useContent();
  const setOptions = useHostStore((s) => s.setOptions);

  useEffect(() => {
    init();
  }, [init]);

  useEffect(() => {
    const onFs = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const phase = session?.phase;
  const canAdvance =
    !!session && !!phase && phase.type !== 'lobby' && phase.type !== 'ended' && !ended;

  // Eine Taste für alles: Im Intro erst durch alle Szenen blättern, in der Diskussion durch
  // die Unterschritte; danach die Session weiterschalten.
  const isIntro = phase?.type === 'intro';
  const isDiscussion = phase?.type === 'discussion';
  const stepForward = useCallback(() => {
    if (isIntro) {
      if (hostIntroController.current?.next()) return;
      // Kamera fährt noch in den Raum (Intro noch nicht eingeblendet): Tastendruck nicht
      // als „Intro überspringen“ werten
      if (!hostIntroController.current && useWorld.getState().travelling) return;
    }
    if (isDiscussion) {
      const controller = hostDiscussionController.current;
      // Panel noch nicht bereit (Kamerafahrt/Übergang): Tastendruck überspringt nichts
      if (!controller) return;
      if (controller.next()) return;
    }
    void advance();
  }, [isIntro, isDiscussion, advance]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      const isSpace = e.code === 'Space' || e.key === ' ';
      const isRight = e.key === 'ArrowRight';
      const isLeft = e.key === 'ArrowLeft';
      // ← blättert im Intro und in der Diskussion einen Schritt zurück (sonst ohne Funktion)
      if (isLeft && (isIntro || isDiscussion)) {
        const target = e.target as HTMLElement | null;
        if (target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA') return;
        const controller = isIntro ? hostIntroController.current : hostDiscussionController.current;
        if (!controller) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        controller.prev();
        return;
      }
      if (!isSpace && !isRight) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      const inField =
        tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || !!target?.isContentEditable;
      if (inField) return;
      // Leertaste auf Buttons/Links soll deren native Aktivierung nicht doppelt auslösen
      if (isSpace && (tag === 'BUTTON' || tag === 'A' || target?.getAttribute('role') === 'button'))
        return;
      if (!canAdvance || acting) return;
      e.preventDefault();
      // IntroPlayer hat eigene globale Tasten-Handler – auf dem Host steuert diese Seite
      // (über hostIntroController) Szenen und Session gemeinsam.
      e.stopImmediatePropagation();
      stepForward();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [stepForward, acting, canAdvance, isIntro, isDiscussion]);

  const toggleFullscreen = () => {
    if (document.fullscreenElement) {
      void document.exitFullscreen();
    } else if (document.documentElement.requestFullscreen) {
      void document.documentElement.requestFullscreen();
    }
  };

  const handleEnd = () => {
    if (window.confirm('Session wirklich beenden? Alle Antworten werden gelöscht.')) {
      void end();
    }
  };

  const participants = session?.participants ?? [];
  const online = participants.filter((p) => p.connected).length;
  const step = session ? Math.min(session.stepIndex + 1, session.totalSteps) : 0;
  const showBar =
    initialized &&
    !!session &&
    !!phase &&
    phase.type !== 'lobby' &&
    phase.type !== 'ended' &&
    !ended;

  // Runde 10: Höhe der festen Host-Leiste als CSS-Variable, damit Raum-Panels nicht
  // darunter verschwinden (die Leiste liegt außerhalb von #main, bleibt also auch
  // während Kamerafahrten sichtbar und bedienbar).
  const barRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!showBar) return;
    const el = barRef.current;
    if (!el) return;
    const root = document.documentElement;
    const update = () => {
      root.style.setProperty(
        '--wk-host-bar-h',
        `${Math.round(el.getBoundingClientRect().height)}px`,
      );
    };
    update();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(update) : null;
    ro?.observe(el);
    window.addEventListener('resize', update);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', update);
      root.style.removeProperty('--wk-host-bar-h');
    };
  }, [showBar]);

  return (
    <>
      <Page bare wide className="pb-28">
        <ConnectionBanner />

        {!initialized ? (
          <div
            className="flex min-h-[70vh] items-center justify-center text-muted"
            aria-busy="true"
          >
            Lädt …
          </div>
        ) : ended ? (
          <HostEnded reason={ended} />
        ) : code && session ? (
          phase?.type === 'lobby' ? (
            <HostLobby session={session} />
          ) : phase?.type === 'ended' ? (
            <HostEnded reason="host-ended" />
          ) : (
            <div className="px-1 py-4 md:px-4">
              {error && (
                <div
                  role="alert"
                  className="mb-4 flex items-center justify-between gap-4 rounded-2xl bg-kind-demand/15 p-4 text-kind-demand ring-1 ring-kind-demand/40"
                >
                  <span>{error}</span>
                  <button
                    type="button"
                    onClick={() => useHostStore.setState({ error: null })}
                    className="rounded-full px-3 py-1 text-sm font-semibold ring-1 ring-kind-demand/40 hover:bg-kind-demand/10"
                  >
                    Schließen
                  </button>
                </div>
              )}
              <HostStage session={session} aggregate={aggregate} />
            </div>
          )
        ) : code || booting ? (
          <div className="flex min-h-[70vh] flex-col items-center justify-center gap-4 text-center">
            <div
              aria-hidden="true"
              className="h-12 w-12 animate-spin rounded-full border-4 border-surface-2 border-t-accent"
            />
            <p className="text-xl text-muted" role="status">
              {booting ? 'Session wird wiederhergestellt …' : 'Session wird vorbereitet …'}
            </p>
          </div>
        ) : (
          <HostSetup />
        )}
      </Page>

      {showBar && (
        <div
          ref={barRef}
          className="wk-host-bar fixed inset-x-0 bottom-0 z-40 border-t-2 border-accent/50 bg-bg/95 backdrop-blur-md"
        >
          <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3 px-5 py-3 md:px-8">
            <div className="flex items-center gap-4 text-base text-muted">
              <span className="font-display text-2xl uppercase tracking-[0.14em] text-ink">
                {session.code}
              </span>
              <span aria-live="polite">
                Schritt <strong className="text-ink">{step}</strong>/{session.totalSteps}
              </span>
              <span className="inline-flex items-center gap-2" aria-live="polite">
                <span
                  aria-hidden="true"
                  className={`inline-block h-2.5 w-2.5 rounded-full ${
                    online > 0 ? 'bg-[var(--color-ans-p2)]' : 'bg-muted'
                  }`}
                />
                {online} online
              </span>
            </div>
            <div className="flex items-center gap-2">
              {plainLanguageAvailable && session && (
                <Button
                  variant="ghost"
                  aria-pressed={session.options.plainLanguage}
                  title="Einfache Sprache für Beamer und alle Handys umschalten"
                  onClick={() => void setOptions({ plainLanguage: !session.options.plainLanguage })}
                >
                  Einfache Sprache: {session.options.plainLanguage ? 'an' : 'aus'}
                </Button>
              )}
              <Button variant="secondary" onClick={toggleFullscreen}>
                {isFullscreen ? 'Vollbild beenden' : 'Vollbild'}
              </Button>
              <Button variant="ghost" onClick={handleEnd} disabled={acting}>
                Beenden
              </Button>
              <Button
                onClick={stepForward}
                disabled={acting || !canAdvance}
                className="min-w-32 text-lg"
                title="Weiter (Leertaste oder →)"
              >
                {acting ? '…' : 'Weiter →'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
