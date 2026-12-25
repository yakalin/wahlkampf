import type { Phase, PublicSessionState } from '@wk/protocol';
import { useContent } from '../../lib/content';
import { Card } from '../../ui';
import { OwnAnswer } from './OwnAnswer';
import { answerKey, usePlayerStore } from './playerStore';
import { pickPerspective } from './perspective';
import { formatClock, useCountdown } from '../group-host/useCountdown';

export function PlayerLobby({ session }: { session: PublicSessionState }) {
  const self = usePlayerStore((s) => s.self);
  const count = session.participants.length;
  return (
    <div className="flex flex-col items-center py-10 text-center">
      <div
        aria-hidden="true"
        className="mb-6 grid h-20 w-20 place-items-center rounded-full bg-accent/15 text-4xl ring-1 ring-accent/40"
      >
        ⏳
      </div>
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">Session {session.code}</p>
      <h1 className="mt-2 text-3xl font-semibold">Warte auf Start</h1>
      <p className="mt-3 max-w-sm text-lg text-muted">
        Der Host startet die Session gleich. Schau auf den großen Bildschirm.
      </p>
      <div className="mt-6 rounded-2xl bg-surface px-5 py-4 ring-1 ring-line">
        <p className="text-xs uppercase tracking-[0.15em] text-muted">Du spielst als</p>
        <p className="mt-1 text-2xl font-semibold">{self?.nickname ?? '…'}</p>
      </div>
      <p className="mt-4 text-sm text-muted" aria-live="polite">
        {count === 1 ? '1 Person ist dabei' : `${count} Personen sind dabei`}
      </p>
      {!session.hostConnected && (
        <p role="status" className="mt-4 rounded-xl bg-kind-demand/15 px-4 py-2 text-sm text-kind-demand">
          Der Host ist gerade nicht verbunden – warte einen Moment.
        </p>
      )}
    </div>
  );
}

export function PlayerIntro({ phase }: { phase: Extract<Phase, { type: 'intro' }> }) {
  const { topic: getTopic } = useContent();
  const topic = getTopic(phase.topicId);
  return (
    <div className="flex flex-col items-center py-10 text-center">
      <div
        aria-hidden="true"
        className="mb-5 grid h-20 w-20 place-items-center rounded-full text-4xl ring-1 ring-line"
        style={{ background: topic ? `${topic.color}30` : undefined }}
      >
        👀
      </div>
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">Einführung</p>
      <h1 className="mt-2 text-3xl font-semibold leading-tight">Schau auf den großen Bildschirm</h1>
      {topic && (
        <div className="mt-6 rounded-2xl bg-surface px-6 py-5 ring-1 ring-line">
          <p className="text-sm text-muted">Thema</p>
          <p className="mt-1 text-2xl font-semibold">{topic.title}</p>
          <p className="mt-1 text-sm text-muted">{topic.subtitle}</p>
        </div>
      )}
    </div>
  );
}

export function PlayerBetween({
  phase,
}: {
  phase: Extract<Phase, { type: 'reveal' | 'discussion' }>;
}) {
  const { thesis: getThesis } = useContent();
  const answers = usePlayerStore((s) => s.answers);
  const session = usePlayerStore((s) => s.session);
  const self = usePlayerStore((s) => s.self);
  const thesis = getThesis(phase.thesisId);
  const countdown = useCountdown(phase.type === 'discussion' ? phase.endsAt : null);
  const round: 1 | 2 = phase.type === 'reveal' ? phase.round : 1;
  const key = answerKey(phase.thesisId, round);
  const hasAnswer = Object.prototype.hasOwnProperty.call(answers, key);
  const value = hasAnswer ? answers[key] : undefined;

  if (phase.type === 'reveal') {
    return (
      <div className="space-y-5 py-4">
        <div className="text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">
            {phase.round === 2 ? 'Zweite Abstimmung – Auflösung' : 'Auflösung'}
          </p>
          <h1 className="mt-2 text-2xl font-semibold leading-snug">Schau auf den großen Bildschirm</h1>
          <p className="mt-2 text-muted">Die Verteilung der Gruppe erscheint auf der großen Leinwand.</p>
        </div>
        <OwnAnswer value={value} round={phase.round} thesisStatement={thesis?.statement} />
      </div>
    );
  }

  const firstQuestion = thesis?.discussion?.questions[0];
  const perspectives = thesis?.discussion?.perspectives ?? [];
  const method = session?.options.discussionMethod ?? 'open';
  // Rollenkarte nur clientseitig aus Teilnehmer-ID + These (kein Server-Zustand, keine
  // Verknüpfung mit Antworten); bei „Offen“ als „Deine Perspektive“, bei „Perspektivwechsel“ als Rolle.
  const role =
    perspectives.length > 0 && (method === 'perspectives' || method === 'open') && self
      ? pickPerspective(self.participantId, phase.thesisId, perspectives)
      : null;

  return (
    <div className="space-y-5 py-4">
      <div className="text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">Diskussion</p>
        {firstQuestion ? (
          <>
            <p className="mt-2 text-xs font-semibold uppercase tracking-[0.16em] text-muted">
              Leitfrage
            </p>
            <h1
              data-testid="player-discussion-question"
              className="mt-1 text-2xl font-semibold leading-snug"
            >
              {firstQuestion}
            </h1>
          </>
        ) : (
          <>
            <h1 className="mt-2 text-3xl font-semibold">Diskutiert mit!</h1>
            <p className="mt-2 text-muted">
              Vergleicht eure Argumente in der Gruppe – schaut auf den großen Bildschirm.
            </p>
          </>
        )}
        {method === 'line' && (
          <p className="mt-2 text-sm text-muted">
            Stell dich im Raum auf die Positionslinie – der große Bildschirm zeigt sie.
          </p>
        )}
        {countdown.active && (
          <p
            role="timer"
            aria-label={`Verbleibende Diskussionszeit: ${countdown.seconds} Sekunden`}
            className="mt-3 inline-block rounded-full bg-surface px-4 py-1.5 font-display text-xl font-semibold tabular-nums text-accent ring-1 ring-line"
          >
            {countdown.expired ? 'Zeit um' : formatClock(countdown.seconds)}
          </p>
        )}
      </div>
      {role && (
        <section
          data-testid="player-perspective"
          aria-label={method === 'perspectives' ? 'Deine Rolle' : 'Deine Perspektive'}
          className="rounded-2xl border-2 border-ink bg-surface p-4 shadow-[3px_3px_0_0_#1a140e]"
        >
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-accent">
            {method === 'perspectives' ? 'Deine Rolle' : 'Deine Perspektive'}
          </p>
          <p className="mt-1 text-xl font-semibold leading-snug">{role.role}</p>
          <p className="mt-1 leading-snug text-muted">{role.prompt}</p>
        </section>
      )}
      <OwnAnswer value={value} round={round} thesisStatement={thesis?.statement} />
      <Card className="text-center text-sm text-muted">
        Deine Antwort siehst nur du auf deinem Gerät – auf dem großen Bildschirm erscheinen nur anonyme
        Verteilungen.
      </Card>
    </div>
  );
}
