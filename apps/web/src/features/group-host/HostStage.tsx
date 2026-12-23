import { useNavigate } from 'react-router';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import type { HostAggregate, Phase, PublicSessionState } from '@wk/protocol';
import { useContent } from '../../lib/content';
import { saveStored } from '../../lib/socket';
import { Button, Card } from '../../ui';
import { IntroPlayer } from '../intro-player/IntroPlayer';
import { HostDiscussion } from './HostDiscussion';
import { HostQuiz } from './HostQuiz';
import { HostReveal } from './HostReveal';
import { HostSummary, SHOWDOWN_STORAGE_KEY } from './HostSummary';
import { HostThesis } from './HostThesis';

function phaseKey(phase: Phase): string {
  switch (phase.type) {
    case 'intro':
      return `intro:${phase.topicId}`;
    case 'quiz':
    case 'quiz-reveal':
      return `${phase.type}:${phase.quizId}`;
    case 'thesis':
    case 'reveal':
      return `${phase.type}:${phase.thesisId}:${phase.round}`;
    case 'discussion':
      return `discussion:${phase.thesisId}`;
    default:
      return phase.type;
  }
}

function HostIntro({ phase }: { phase: Extract<Phase, { type: 'intro' }> }) {
  const { topic: getTopic } = useContent();
  const topic = getTopic(phase.topicId);
  if (!topic) return <p className="text-center text-2xl text-muted">Thema nicht gefunden.</p>;
  return (
    <div className="mx-auto max-w-5xl py-4">
      <div className="mb-5 text-center">
        <p className="text-lg font-semibold uppercase tracking-[0.2em] text-accent">Themenraum</p>
        <h2 className="mt-1 text-3xl font-semibold md:text-4xl">{topic.title}</h2>
        <p className="mt-1 text-lg text-muted">{topic.subtitle}</p>
      </div>
      <IntroPlayer scenes={topic.intro.scenes} color={topic.color} autoplay onDone={() => {}} />
    </div>
  );
}

function HostShowdownGate({
  session,
  aggregate,
}: {
  session: PublicSessionState;
  aggregate: HostAggregate | null;
}) {
  const navigate = useNavigate();
  const k = session.options.minGroupSize;
  const gm = aggregate?.groupMatches ?? null;
  const data = gm && !gm.suppressed ? gm.data : null;

  const openShowdown = () => {
    if (!data) return;
    saveStored(SHOWDOWN_STORAGE_KEY, {
      program: data.program,
      fighterMode: session.options.fighterMode,
    });
    void navigate('/showdown?mode=group');
  };

  return (
    <div className="mx-auto flex max-w-3xl flex-col items-center py-12 text-center">
      <p className="text-lg font-semibold uppercase tracking-[0.2em] text-accent">Finaler Showdown</p>
      <h2 className="mt-3 text-4xl font-semibold md:text-5xl">Bereit für die Arena?</h2>
      <p className="mt-4 max-w-xl text-xl text-muted">
        Der Showdown zeigt die durchschnittliche Übereinstimmung der Gruppe mit den Parteien als
        Visualisierung – keine Wahlempfehlung.
      </p>
      <p className="mt-2 text-base text-muted">
        Figuren: {session.options.fighterMode === 'logo' ? 'Nur Parteilogos' : 'Stilisierte Personen'}
      </p>
      {!data && (
        <Card className="mt-6 w-full text-lg text-muted">
          {gm && gm.suppressed
            ? `Zu wenige Antworten für eine anonyme Anzeige (mind. ${k}). Der Showdown kann nicht berechnet werden.`
            : 'Das Gruppenergebnis wird noch berechnet …'}
        </Card>
      )}
      <Button size="lg" onClick={openShowdown} disabled={!data} className="mt-7 min-w-56 text-lg">
        Zum Showdown →
      </Button>
    </div>
  );
}

export function HostStage({
  session,
  aggregate,
}: {
  session: PublicSessionState;
  aggregate: HostAggregate | null;
}) {
  const reduced = useReducedMotion() ?? false;
  const phase = session.phase;

  if (phase.type === 'lobby' || phase.type === 'ended') return null;

  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.section
        key={phaseKey(phase)}
        initial={reduced ? false : { opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        exit={reduced ? undefined : { opacity: 0, y: -16 }}
        transition={{ duration: 0.3 }}
      >
        {phase.type === 'intro' && <HostIntro phase={phase} />}
        {(phase.type === 'quiz' || phase.type === 'quiz-reveal') && (
          <HostQuiz phase={phase} session={session} aggregate={aggregate} />
        )}
        {phase.type === 'thesis' && <HostThesis phase={phase} session={session} />}
        {phase.type === 'reveal' && <HostReveal phase={phase} session={session} aggregate={aggregate} />}
        {phase.type === 'discussion' && <HostDiscussion phase={phase} />}
        {phase.type === 'summary' && <HostSummary session={session} aggregate={aggregate} />}
        {phase.type === 'showdown' && <HostShowdownGate session={session} aggregate={aggregate} />}
      </motion.section>
    </AnimatePresence>
  );
}
