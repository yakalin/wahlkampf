import { useEffect, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import { Button, ButtonLink, Page } from '../ui';
import { ConnectionBanner } from '../features/group-host/ConnectionBanner';
import { PlayerBetween, PlayerIntro, PlayerLobby } from '../features/group-player/PlayerScreens';
import { PlayerQuiz } from '../features/group-player/PlayerQuiz';
import { PlayerResult } from '../features/group-player/PlayerResult';
import { PlayerThesis } from '../features/group-player/PlayerThesis';
import { usePlayerStore } from '../features/group-player/playerStore';
import { useSessionPlainLanguage } from '../lib/plainLanguage';

export default function Play() {
  const navigate = useNavigate();
  const init = usePlayerStore((s) => s.init);
  const initialized = usePlayerStore((s) => s.initialized);
  const status = usePlayerStore((s) => s.status);
  const code = usePlayerStore((s) => s.code);
  const session = usePlayerStore((s) => s.session);
  useSessionPlainLanguage(session?.options.plainLanguage);
  const self = usePlayerStore((s) => s.self);
  const error = usePlayerStore((s) => s.error);
  const endReason = usePlayerStore((s) => s.endReason);
  const leave = usePlayerStore((s) => s.leave);

  useEffect(() => {
    init();
  }, [init]);

  const phase = session?.phase;
  const isEnded = status === 'ended' || phase?.type === 'ended';
  const hostOffline = !!session && status === 'joined' && !session.hostConnected;
  const goNewSession = () => {
    leave();
    void navigate('/join');
  };

  let content: ReactNode;

  if (!initialized) {
    content = (
      <div className="flex min-h-[60vh] items-center justify-center text-muted" aria-busy="true">
        Lädt …
      </div>
    );
  } else if (status === 'kicked') {
    content = (
      <div className="flex flex-col items-center py-16 text-center">
        <div
          aria-hidden="true"
          className="mb-5 grid h-20 w-20 place-items-center rounded-full bg-kind-demand/15 text-4xl ring-1 ring-kind-demand/40"
        >
          🚪
        </div>
        <h1 className="text-3xl font-semibold">Du wurdest aus der Session entfernt</h1>
        <p className="mt-3 max-w-sm text-muted">
          Der Host hat dich aus der Runde genommen. Du kannst mit einem neuen Nickname wieder beitreten.
        </p>
        <Button size="lg" className="mt-7" onClick={goNewSession}>
          Neu beitreten
        </Button>
      </div>
    );
  } else if (status === 'error') {
    content = (
      <div className="flex flex-col items-center py-16 text-center">
        <div
          aria-hidden="true"
          className="mb-5 grid h-20 w-20 place-items-center rounded-full bg-kind-demand/15 text-4xl ring-1 ring-kind-demand/40"
        >
          🔍
        </div>
        <h1 className="text-3xl font-semibold">Session nicht gefunden</h1>
        <p role="alert" className="mt-3 max-w-sm text-muted">
          {error ?? 'Die Session wurde nicht gefunden oder ist abgelaufen.'}
        </p>
        <ButtonLink to="/join" size="lg" className="mt-7">
          Neuen Code eingeben
        </ButtonLink>
      </div>
    );
  } else if (isEnded) {
    content = (
      <div className="space-y-6 py-4">
        <div className="text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">Session beendet</p>
          <h1 className="mt-2 text-3xl font-semibold">Danke fürs Mitmachen!</h1>
          <p className="mt-2 text-muted">
            {endReason === 'expired'
              ? 'Die Session ist abgelaufen. Alle Antworten wurden vom Server gelöscht.'
              : 'Die Session wurde beendet. Alle Antworten wurden vom Server gelöscht.'}
          </p>
        </div>
        <PlayerResult />
        <div className="flex flex-col items-center gap-3">
          <Button size="lg" className="w-full" onClick={goNewSession}>
            Neuer Session beitreten
          </Button>
          <ButtonLink to="/" variant="ghost">
            Zur Startseite
          </ButtonLink>
        </div>
      </div>
    );
  } else if (
    (status === 'booting' || status === 'joining' || (status === 'joined' && !session)) &&
    code !== null
  ) {
    content = (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 text-center">
        <div
          aria-hidden="true"
          className="h-12 w-12 animate-spin rounded-full border-4 border-surface-2 border-t-accent"
        />
        <p className="text-muted" role="status">
          Verbinde mit Session {code} …
        </p>
      </div>
    );
  } else if (!code && !session) {
    content = (
      <div className="flex flex-col items-center py-16 text-center">
        <div
          aria-hidden="true"
          className="mb-5 grid h-20 w-20 place-items-center rounded-full bg-surface text-4xl ring-1 ring-line"
        >
          📱
        </div>
        <h1 className="text-3xl font-semibold">Du bist in keiner Session</h1>
        <p className="mt-3 max-w-sm text-muted">
          Gib den Session-Code vom großen Bildschirm ein oder scanne den QR-Code, um beizutreten.
        </p>
        <ButtonLink to="/join" size="lg" className="mt-7">
          Session beitreten
        </ButtonLink>
      </div>
    );
  } else if (session && phase) {
    switch (phase.type) {
      case 'lobby':
        content = <PlayerLobby session={session} />;
        break;
      case 'intro':
        content = <PlayerIntro phase={phase} />;
        break;
      case 'quiz':
      case 'quiz-reveal':
        content = <PlayerQuiz phase={phase} />;
        break;
      case 'thesis':
        content = <PlayerThesis phase={phase} />;
        break;
      case 'reveal':
      case 'discussion':
        content = <PlayerBetween phase={phase} />;
        break;
      case 'showdown':
        content = (
          <div className="space-y-5 py-10 text-center">
            <div
              aria-hidden="true"
              className="mx-auto grid h-20 w-20 place-items-center rounded-full bg-accent/15 text-4xl ring-1 ring-accent/40"
            >
              🎬
            </div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">Wahlkampf</p>
            <h1 className="text-2xl font-semibold leading-snug">
              Schaut auf den großen Bildschirm – der Wahlkampf läuft!
            </h1>
            <p className="mt-2 text-muted">
              Im Plenarsaal treten die Parteien im Grand Reveal gegeneinander an. Dein persönliches
              Ergebnis erscheint danach.
            </p>
          </div>
        );
        break;
      case 'summary':
        content = (
          <div className="space-y-5 py-4">
            <div className="text-center">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">Fast geschafft</p>
              <h1 className="mt-2 text-2xl font-semibold">Dein Ergebnis</h1>
              <p className="mt-2 text-muted">
                Das Gruppenergebnis erscheint auf dem großen Bildschirm. Deine persönliche Auswertung
                siehst nur du hier:
              </p>
            </div>
            <PlayerResult />
          </div>
        );
        break;
    }
  } else {
    content = (
      <div className="flex min-h-[60vh] items-center justify-center text-muted" aria-busy="true">
        Lädt …
      </div>
    );
  }

  const showHeader = initialized && status === 'joined' && session && !isEnded;

  return (
    <Page bare>
      <ConnectionBanner />
      <div className="mx-auto min-h-dvh w-full max-w-lg px-4 py-5">
        <Link
          to="/"
          className="mb-3 inline-flex items-baseline font-display text-lg uppercase leading-none tracking-wide text-ink"
        >
          Wahlkampf<span className="text-accent">!</span>
        </Link>
        {showHeader && (
          <div className="mb-4 flex items-center justify-between gap-3 text-sm text-muted">
            <span className="rounded-md bg-surface-2 px-3 py-1 font-display text-base uppercase tracking-[0.15em] text-accent ring-1 ring-line">
              {session.code}
            </span>
            {self && <span className="truncate">Angemeldet als {self.nickname}</span>}
          </div>
        )}
        {hostOffline && phase?.type !== 'lobby' && (
          <div
            role="status"
            className="mb-4 rounded-2xl bg-kind-demand/15 px-4 py-3 text-sm text-kind-demand ring-1 ring-kind-demand/40"
          >
            Der Host ist gerade nicht verbunden. Warte einen Moment – die Session geht gleich weiter.
          </div>
        )}
        {content}
      </div>
    </Page>
  );
}
