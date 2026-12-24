import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import type { HostAggregate, Phase, PublicSessionState } from '@wk/protocol';
import { useContent } from '../../lib/content';
import { IntroPlayer } from '../intro-player/IntroPlayer';
import { hostIntroController } from './introControl';
import { HostDiscussion } from './HostDiscussion';
import { HostQuiz } from './HostQuiz';
import { HostReveal } from './HostReveal';
import { HostShowdown } from './HostShowdown';
import { HostSummary } from './HostSummary';
import { HostThesis } from './HostThesis';
import { HostWorldStage, type HostRoomPhase } from './world/HostWorldStage';
import { useWorld } from '../world3d/store';

function isHostRoomPhase(phase: Phase): phase is HostRoomPhase {
  return (
    phase.type === 'intro' ||
    phase.type === 'quiz' ||
    phase.type === 'quiz-reveal' ||
    phase.type === 'thesis' ||
    phase.type === 'reveal' ||
    phase.type === 'discussion'
  );
}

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
      <IntroPlayer
        scenes={topic.intro.scenes}
        color={topic.color}
        autoplay
        onDone={() => {}}
        controllerRef={hostIntroController}
      />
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
  const worldOn = useWorld((s) => s.enabled);
  const phase = session.phase;

  if (phase.type === 'lobby' || phase.type === 'ended') return null;

  // Runde 10: Bei aktiver 3D-Welt laufen die Themenraum-Phasen als Comic-Panels über
  // dem 3D-Raum (Portal, Struktur wie im Solo-Raum). Showdown/Summary bleiben hier.
  if (worldOn && isHostRoomPhase(phase)) {
    return <HostWorldStage session={session} aggregate={aggregate} phase={phase} />;
  }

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
        {phase.type === 'reveal' && (
          <HostReveal phase={phase} session={session} aggregate={aggregate} />
        )}
        {phase.type === 'discussion' && <HostDiscussion phase={phase} />}
        {phase.type === 'summary' && <HostSummary session={session} aggregate={aggregate} />}
        {phase.type === 'showdown' && (
          <HostShowdown key={session.code} session={session} aggregate={aggregate} />
        )}
      </motion.section>
    </AnimatePresence>
  );
}
