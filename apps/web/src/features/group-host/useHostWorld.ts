/**
 * Runde 10: 3D-Welt im Gruppen-Host.
 *
 * Der Host bleibt die ganze Session auf `/host`; die Kamera-Station wird deshalb nicht aus
 * der URL, sondern aus der Session-Phase abgeleitet:
 *
 *   Setup/Lobby  → Vorplatz (Teilnehmende erscheinen als Figuren mit Namen, `crowd`)
 *   Thema        → Themenraum (Intro: Kamera folgt den Szenen wie im Solo-Rundgang;
 *                  Quiz/These/Verteilung/Diskussion: Raum-Ansicht der jeweiligen Phase)
 *   Wahlkampf    → Plenarsaal (Arena)
 *   Auswertung   → Plenarsaal-Anzeigetafel, Abgeordnete nach GRUPPEN-Übereinstimmung gefärbt
 *
 * Datenschutz: Nicknames gehen nur in der Lobby an die Welt (`crowd`); ab Session-Start
 * wird die Liste geleert, damit nie Namen neben Meinungsdaten stehen.
 */
import { useEffect, useMemo } from 'react';
import type { Topic } from '@wk/content-schema';
import { selectTheses, type HostAggregate, type Phase, type PublicSessionState } from '@wk/protocol';
import { useContent } from '../../lib/content';
import { coloringFromScope } from '../results/scopes';
import { useImmersion, type RoomPhase } from '../room/immersion/store';
import { useIntroSceneIndex } from '../room/immersion/useIntroScene';
import { useStation, useWorld, type Station } from '../world3d/store';
import { scopeGroupMatches, useHostSummarySelection } from './plenary/hostSummaryScope';

/** Themen der Session in Plan-Reihenfolge. */
export function sessionTopics(
  allTopics: readonly Topic[],
  session: PublicSessionState | null,
): Topic[] {
  const ids = session?.options.topics;
  if (ids && ids.length > 0) {
    return ids
      .map((id) => allTopics.find((t) => t.id === id))
      .filter((t): t is Topic => !!t);
  }
  return [...allTopics];
}

/** Themen-ID der aktuellen Phase (oder null). */
export function phaseTopicId(phase: Phase | undefined): string | null {
  if (!phase) return null;
  return 'topicId' in phase ? phase.topicId : null;
}

/** Kamera-Station für eine Host-Phase. */
export function stationForHostPhase(phase: Phase | undefined): Station {
  if (!phase || phase.type === 'lobby') return { kind: 'entrance' };
  switch (phase.type) {
    case 'intro':
    case 'quiz':
    case 'quiz-reveal':
    case 'thesis':
    case 'reveal':
    case 'discussion':
      return { kind: 'room', topicId: phase.topicId };
    case 'showdown':
      return { kind: 'plenary', view: 'arena' };
    case 'summary':
      // Gruppenauswertung: Sitzansicht über dem Rednerpult auf die gefärbten Sitzreihen
      // (analog zur Solo-`seats`-Ansicht; die schmale Panel-Spalte lässt den Saal sichtbar).
      return { kind: 'plenary', view: 'seats' };
    case 'ended':
      return { kind: 'entrance' };
  }
}

/** Raum-Phase der Immersion (Kamera-Blickpunkte/Requisiten) für eine Host-Phase. */
export function roomPhaseForHost(phase: Phase | undefined): RoomPhase {
  switch (phase?.type) {
    case 'intro':
      return 'intro';
    case 'quiz':
    case 'quiz-reveal':
      return 'quiz';
    case 'thesis':
    case 'reveal':
    case 'discussion':
      return 'theses';
    default:
      return 'idle';
  }
}

/**
 * Steuert die 3D-Welt aus dem Host-Zustand. Im Host einmal aufrufen (auch ohne Session:
 * Setup-Bildschirm zeigt den Vorplatz).
 */
export function useHostWorld(session: PublicSessionState | null, aggregate: HostAggregate | null) {
  const { bundle, topic: getTopic } = useContent();
  const phase = session?.phase;

  const topics = useMemo(() => sessionTopics(bundle.topics, session), [bundle.topics, session]);
  const topicIds = useMemo(() => topics.map((t) => t.id), [topics]);
  const currentTopicId = phaseTopicId(phase);
  const atEnd = phase?.type === 'showdown' || phase?.type === 'summary' || phase?.type === 'ended';

  // Fortschritt an den Türen: alle Themen vor dem aktuellen (bzw. alle am Ende)
  const completed = useMemo(() => {
    if (atEnd) return topicIds;
    if (!currentTopicId) return [];
    const idx = topicIds.indexOf(currentTopicId);
    return idx > 0 ? topicIds.slice(0, idx) : [];
  }, [atEnd, currentTopicId, topicIds]);

  /* ---------------- Tour-Override + Präsentationsmodus ---------------- */

  const setTourOverride = useWorld((s) => s.setTourOverride);
  const setInteractive = useWorld((s) => s.setInteractive);
  const setCrowd = useWorld((s) => s.setCrowd);
  const setPlenaryColoring = useWorld((s) => s.setPlenaryColoring);

  const topicKey = topicIds.join('|');
  const completedKey = completed.join('|');
  useEffect(() => {
    setTourOverride({ topicIds: topicKey ? topicKey.split('|') : [], completed: completedKey ? completedKey.split('|') : [] });
  }, [topicKey, completedKey, setTourOverride]);

  useEffect(() => {
    setInteractive(false);
    return () => {
      setInteractive(true);
      setTourOverride(null);
      setCrowd([]);
      setPlenaryColoring(null);
      useImmersion.getState().clear();
    };
  }, [setInteractive, setTourOverride, setCrowd, setPlenaryColoring]);

  /* ---------------- Station ---------------- */

  const station = stationForHostPhase(phase);
  useStation(station);

  /* ---------------- Lobby-Figuren (nur Lobby!) ---------------- */

  const inLobby = !session || phase?.type === 'lobby';
  const participants = session?.participants;
  const crowdKey = inLobby
    ? (participants ?? []).map((p) => `${p.id}:${p.connected ? 1 : 0}:${p.nickname}`).join('\n')
    : '';
  useEffect(() => {
    if (!inLobby || !participants) {
      setCrowd([]);
      return;
    }
    setCrowd(participants.map((p) => ({ id: p.id, name: p.nickname, connected: p.connected })));
    // crowdKey bündelt die relevanten Änderungen der Teilnehmerliste
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [crowdKey, inLobby, setCrowd]);

  /* ---------------- Raum-Immersion (Kamera folgt Szenen/Phasen) ---------------- */

  const roomTopic = currentTopicId ? getTopic(currentTopicId) : undefined;
  const roomPhase = roomPhaseForHost(phase);
  const scenes = roomTopic?.intro.scenes ?? [];
  const sceneIndex = useIntroSceneIndex(roomPhase === 'intro' && !!roomTopic, scenes);
  const thesisIds = useMemo(() => {
    if (!roomTopic) return [] as string[];
    // gleiche Auswahl wie im Session-Plan (Kern/alle laut Optionen)
    return selectTheses(bundle, roomTopic, session?.options.thesisSet ?? 'core');
  }, [bundle, roomTopic, session?.options.thesisSet]);
  const thesisIndex =
    phase && 'thesisId' in phase ? Math.max(0, thesisIds.indexOf(phase.thesisId)) : 0;
  const quizIndex =
    phase && 'quizId' in phase && roomTopic ? Math.max(0, roomTopic.quiz.indexOf(phase.quizId)) : 0;

  const sync = useImmersion((s) => s.sync);
  useEffect(() => {
    if (!roomTopic) {
      useImmersion.getState().clear();
      return;
    }
    sync({
      topicId: roomTopic.id,
      phase: roomPhase,
      sceneIndex,
      quizIndex,
      thesisIndex,
      thesisTotal: Math.max(1, thesisIds.length),
      // Neutraler Fortschritt (keine Antwortwerte): Thesen vor der aktuellen gelten als erledigt
      answeredCount: roomPhase === 'theses' ? thesisIndex : 0,
    });
  }, [sync, roomTopic, roomPhase, sceneIndex, quizIndex, thesisIndex, thesisIds.length]);

  /* ---------------- Sitzfärbung nach Gruppenergebnis ---------------- */

  // Runde 10: Die Auswertungs-Panels können Gesamt / Raum und Programm / Abstimmungen
  // umschalten. Die Färbung im Plenarsaal folgt derselben Auswahl (Standard: Programm · Gesamt).
  const summarySource = useHostSummarySelection((s) => s.source);
  const summaryScope = useHostSummarySelection((s) => s.scopeId);
  const gm = aggregate?.groupMatches ?? null;
  const coloring = useMemo(() => {
    if (phase?.type !== 'summary' || !gm || gm.suppressed) return null;
    const partyById = new Map(bundle.parties.map((p) => [p.id, p]));
    const sourceMatches = gm.data[summarySource];
    if (!sourceMatches || sourceMatches.length === 0) return null;
    const ordered = scopeGroupMatches(
      sourceMatches,
      summaryScope,
      (id) => partyById.get(id)?.name ?? id,
    );
    return coloringFromScope(
      `group:${summarySource}:${summaryScope}`,
      ordered.map((m) => ({
        partyId: m.partyId,
        color: partyById.get(m.partyId)?.color ?? '#6b7280',
        percent: m.percent,
      })),
    );
  }, [phase?.type, gm, bundle.parties, summarySource, summaryScope]);
  useEffect(() => {
    setPlenaryColoring(coloring);
  }, [coloring, setPlenaryColoring]);

  return { station, topics, sceneIndex, roomTopic, roomPhase };
}
