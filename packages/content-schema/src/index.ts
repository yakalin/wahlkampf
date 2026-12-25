/**
 * Inhaltsschema für Content-Packs.
 *
 * Alle politischen Inhalte (Themen, Thesen, Positionen, Quellen, Figuren) werden als YAML
 * unter `content/packs/<pack>/` gepflegt, mit diesen Schemas validiert und von
 * `scripts/build-content.ts` zu einem `ContentBundle` (JSON) zusammengefügt.
 * Frontend und Server konsumieren ausschließlich das Bundle.
 */
import { z } from 'zod';

const id = z
  .string()
  .regex(/^[a-z0-9][a-z0-9-]*$/, 'IDs bestehen aus Kleinbuchstaben, Ziffern und Bindestrichen');
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Datum im Format JJJJ-MM-TT');
const color = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Farbe als #RRGGBB');

/* ------------------------------------------------------------------ */
/* Quellen                                                             */
/* ------------------------------------------------------------------ */

export const SourceSchema = z.object({
  id,
  title: z.string().min(1),
  publisher: z.string().min(1),
  url: z.url().optional(),
  /** Veröffentlichungsdatum der Quelle */
  published: isoDate.optional(),
  /** Datum des letzten Abrufs/Prüfung */
  accessed: isoDate,
});
export type Source = z.infer<typeof SourceSchema>;

/* ------------------------------------------------------------------ */
/* Pack-Metadaten                                                      */
/* ------------------------------------------------------------------ */

export const PackSchema = z.object({
  id,
  title: z.string(),
  /** z. B. "Bundestagswahl 2025" */
  election: z.string(),
  /** Stand der Inhalte (für Nutzer sichtbar) */
  updated: isoDate,
  /** Veröffentlichtes Kriterium, nach dem Parteien aufgenommen wurden (Pflicht!) */
  party_selection_criterion: z.string().min(20),
  /** Reihenfolge der Parteien im Pack (Anzeige kann trotzdem zufällig/alphabetisch sein) */
  parties: z.array(id).min(2),
  /** Standard-Reihenfolge der Themenräume */
  topics: z.array(id).min(1),
  /**
   * Themen, die im Gruppenmodus (Host-Setup) standardmäßig vorausgewählt sind.
   * Ohne Angabe: alle Themen. Hält die Standard-Session kurz, wenn das Pack viele Räume hat.
   */
  default_topics: z.array(id).min(1).optional(),
  /** Hinweise/Disclaimer, die auf Start- und Ergebnisseite angezeigt werden */
  disclaimer: z.string(),
  /** Status der redaktionellen Prüfung. "draft" wird in der UI deutlich gekennzeichnet. */
  review_status: z.enum(['draft', 'reviewed']),
});
export type Pack = z.infer<typeof PackSchema>;

/* ------------------------------------------------------------------ */
/* Parteien & Kämpfer                                                  */
/* ------------------------------------------------------------------ */

export const PartySchema = z.object({
  id,
  name: z.string(),
  short: z.string(),
  color,
  /** Kontrastfarbe für Text auf `color` */
  text_color: color.default('#ffffff'),
  logo: z.string().optional(),
  website: z.url().optional(),
});
export type Party = z.infer<typeof PartySchema>;

export const CatchphraseSchema = z.object({
  text: z.string(),
  /** Wenn gesetzt: belegte Forderung. Ohne Quelle nur generische Kampfsprüche, KEINE erfundenen Zitate. */
  source: id.optional(),
});

/**
 * Aussehen einer stilisierten Karikatur (prozedural gerendert, keine Fotos).
 * Redaktion kann Merkmale ohne Code-Änderung anpassen. Neutral beschreiben, nicht abwertend.
 */
export const AppearanceSchema = z.object({
  /** relative Körpergröße */
  height: z.number().min(0.85).max(1.15).default(1),
  build: z.enum(['slim', 'average', 'broad']).default('average'),
  skin: color.default('#f1c7a5'),
  hair_style: z
    .enum(['bald', 'receding', 'buzz', 'short', 'side_part', 'swept_back', 'tousled', 'curly', 'bob', 'long', 'ponytail', 'bun'])
    .default('short'),
  hair_color: color.default('#4a3b2c'),
  glasses: z.enum(['none', 'round', 'rectangular', 'rimless']).default('none'),
  facial_hair: z.enum(['none', 'stubble', 'beard', 'mustache']).default('none'),
  outfit: z.enum(['suit', 'blazer', 'sweater', 'shirt']).default('suit'),
  outfit_color: color.default('#2b3445'),
  shirt_color: color.default('#f2f2f2'),
  tie: z.boolean().default(false),
  accessory: z.enum(['none', 'scarf', 'earrings', 'pocket_square', 'necklace', 'pearls']).default('none'),
  /** Gesichtsform (optional, Standard oval) – variiert Kiefer/Wangen/Kinn-Silhouette */
  face_shape: z.enum(['oval', 'long', 'round', 'angular', 'heart', 'square']).optional(),
  /** Kinnform (optional, Standard regular) */
  chin: z.enum(['regular', 'prominent', 'rounded', 'pointed']).optional(),
  /** Nasenform (optional, Standard regular) */
  nose: z.enum(['regular', 'long', 'broad', 'pointed', 'round']).optional(),
  /** Augenbrauenform (optional, Standard regular) */
  brows: z.enum(['regular', 'thin', 'thick', 'arched', 'straight']).optional(),
  /** Augenform (optional, Standard regular) */
  eyes: z.enum(['regular', 'narrow', 'wide']).optional(),
  /** Mund-/Blickausdruck (optional, Standard neutral) */
  expression: z.enum(['neutral', 'smile', 'grin', 'relaxed', 'serious']).optional(),
  /** Zusätzliche Haar-Details: Stirnlocke/Insel bei zurückweichendem Haar, Strähnen bei langem Haar */
  hair_front: z.enum(['none', 'tuft', 'strands']).optional(),
  /** Freitext-Hinweis für Gestaltung/Redaktion (nicht angezeigt) */
  notes: z.string().optional(),
});
export type Appearance = z.infer<typeof AppearanceSchema>;

export const FighterSchema = z.object({
  id,
  party: id,
  display_name: z.string(),
  appearance: AppearanceSchema.default(AppearanceSchema.parse({})),
  /** person = stilisierte Karikatur der Person, logo = neutraler Partei-Skin */
  mode: z.enum(['person', 'logo']),
  /** Pfad relativ zu /assets/fighters/ – Platzhalter erlaubt */
  sprite: z.string().optional(),
  /** Grundfarbe der Figur (fallback: Parteifarbe) */
  color: color.optional(),
  catchphrases: z.array(CatchphraseSchema).min(1),
  /**
   * Sieger-Animation: Vorlage aus dem Code + Einblendung. Gutmütig, an öffentlich bekanntem Image
   * angelehnt, gleich aufwendig für alle, keine erfundenen Zitate, keine ideologischen Symbole.
   */
  victory: z
    .object({
      template: z.enum([
        'generic_dance',
        'pilot_flyby',
        'deadpan_doppelwumms',
        'kitchen_table',
        'alphorn',
        'selfie_viral',
        // Runde 4: parteispezifische Satire-Animationen (gleich aufwendig für alle)
        'deportation_flight',
        'money_rain',
        'pirate_patch',
        'heat_pump_rain',
        'rent_cap_smash',
      ]),
      /** kurze Einblendung, z. B. "Ehrenrunde im Tiefflug!" */
      caption: z.string().max(60),
      /**
       * Ausruf der Figur (Sprechblase). Muss sich an einer belegten öffentlichen Aussage oder einem
       * Wahlkampf-Slogan orientieren – keine frei erfundenen Zitate. Beleg in `shout_source`.
       */
      shout: z.string().max(60).optional(),
      /** Quelle/Beleg für den Ausruf (Freitext, z. B. "Rede Parteitag Riesa, 11.01.2025") */
      shout_source: z.string().optional(),
      /** Satire-Kennzeichnung im Bild (Standard: true) */
      satire: z.boolean().default(true),
    })
    .default({ template: 'generic_dance', caption: 'Siegertanz!', satire: true }),
});
export type Fighter = z.infer<typeof FighterSchema>;
export type VictoryTemplate = Fighter['victory']['template'];

/* ------------------------------------------------------------------ */
/* Showdown-Kommentar (redaktionell pflegbar)                          */
/* ------------------------------------------------------------------ */

/**
 * Platzhalter: {topic} {attacker} {defender} {winner} {percent}
 * attacker/defender/winner werden mit Parteikürzeln bzw. Namen der Figuren ersetzt.
 * Parteineutral formulieren; keine Zitate realer Personen.
 */
export const COMMENTARY_CATEGORIES = [
  'intro',
  'round_start',
  'hit',
  'combo',
  'big_hit',
  'dodge',
  'knockdown',
  'comeback',
  'close_race',
  'ko',
  'tie',
  'finale',
  'victory',
  'no_result',
] as const;
export type CommentaryCategory = (typeof COMMENTARY_CATEGORIES)[number];

export const CommentarySchema = z.object({
  lines: z.record(z.enum(COMMENTARY_CATEGORIES), z.array(z.string().min(3).max(90)).min(1)),
});
export type Commentary = z.infer<typeof CommentarySchema>;

/* ------------------------------------------------------------------ */
/* Intro-Szenen (filmische Einführung)                                 */
/* ------------------------------------------------------------------ */

/** Trennung von Fakten, Forderungen und Interpretationen – wird in der UI sichtbar markiert. */
export const ContentKind = z.enum(['fact', 'demand', 'interpretation', 'context']);
export type ContentKind = z.infer<typeof ContentKind>;

const sceneBase = {
  /** Anzeigedauer in Sekunden (Autoplay) */
  duration: z.number().positive().max(30).default(6),
  /** Sprechertext/Untertitel. Dient auch als Transkript für Barrierefreiheit. */
  narration: z.string().optional(),
};

export const TitleSceneSchema = z.object({
  type: z.literal('title'),
  ...sceneBase,
  title: z.string(),
  subtitle: z.string().optional(),
});

export const TextSceneSchema = z.object({
  type: z.literal('text'),
  ...sceneBase,
  kind: ContentKind,
  heading: z.string().optional(),
  text: z.string(),
  source: id.optional(),
});

export const StatSceneSchema = z.object({
  type: z.literal('stat'),
  ...sceneBase,
  kind: ContentKind.default('fact'),
  value: z.string(),
  label: z.string(),
  source: id,
});

export const ChartSceneSchema = z.object({
  type: z.literal('chart'),
  ...sceneBase,
  chart: z.enum(['bar', 'line']),
  title: z.string(),
  unit: z.string().optional(),
  data: z.array(z.object({ label: z.string(), value: z.number() })).min(2),
  source: id,
});

export const PositionsSceneSchema = z.object({
  type: z.literal('positions'),
  ...sceneBase,
  heading: z.string(),
  /** Neutral beschriebene Positionsspektren – ohne Parteizuordnung im Intro */
  items: z.array(z.object({ label: z.string(), text: z.string() })).min(2),
});

export const SceneSchema = z.discriminatedUnion('type', [
  TitleSceneSchema,
  TextSceneSchema,
  StatSceneSchema,
  ChartSceneSchema,
  PositionsSceneSchema,
]);
export type Scene = z.infer<typeof SceneSchema>;

/* ------------------------------------------------------------------ */
/* Themen, Thesen, Quiz                                                */
/* ------------------------------------------------------------------ */

/**
 * Anklickbare Requisite in einem Themenraum (Immersion): verweist auf eine
 * existierende Intro-Szene, deren Inhalt (inkl. Quellenangabe) als Comic-
 * Sprechblase erscheint. So werden keine neuen Fakten behauptet – nur
 * vorhandene, geprüfte Inhalte wiederverwendet.
 */
export const HotspotSchema = z.object({
  /** Requisiten-Schlüssel im 3D-Raum (z. B. "wind", "solar", "servers") */
  prop: id,
  /** Kurzes Label für die Tastatur-/2D-Liste */
  label: z.string().min(1).max(40),
  /** 0-basierter Index in `topic.intro.scenes` */
  scene: z.number().int().nonnegative(),
});
export type Hotspot = z.infer<typeof HotspotSchema>;

export const TopicSchema = z.object({
  id,
  title: z.string(),
  subtitle: z.string(),
  color,
  /** Emoji oder Icon-Name für die Tür in der Eingangshalle */
  icon: z.string(),
  intro: z.object({ scenes: z.array(SceneSchema).min(1) }),
  theses: z.array(id).min(1),
  quiz: z.array(id).default([]),
  /** Optionale Folgeräume für verzweigte Touren (nur Empfehlung der Reihenfolge) */
  next_topics: z.array(id).default([]),
  /** Entdeckbare Requisiten im 3D-Raum (Verweis auf Intro-Szenen) */
  hotspots: z.array(HotspotSchema).max(4).default([]),
});
export type Topic = z.infer<typeof TopicSchema>;

/**
 * Argument für/gegen eine These. Einfacher Text (wie bisher) oder Objekt mit optionaler
 * Quelle und Einordnung. `kind: fact` braucht eine Quelle (geprüft in `validateBundle`).
 */
export const ThesisArgumentSchema = z.union([
  z.string().min(1),
  z.object({
    text: z.string().min(1),
    source: id.optional(),
    kind: z.enum(['fact', 'demand', 'interpretation']).optional(),
  }),
]);
export type ThesisArgument = z.infer<typeof ThesisArgumentSchema>;
export interface ThesisArgumentObject {
  text: string;
  source?: string;
  kind?: 'fact' | 'demand' | 'interpretation';
}
/** Vereinheitlicht ein Argument zu `{ text, source?, kind? }`. */
export function toArgument(a: ThesisArgument): ThesisArgumentObject {
  return typeof a === 'string' ? { text: a } : a;
}

/** Rollenkarte für den Perspektivwechsel in der Diskussion. */
export const PerspectiveSchema = z.object({
  /** z. B. "Pendlerin vom Land" – ausgewogen, keine Karikaturen */
  role: z.string().min(1).max(48),
  /** Frage aus Sicht der Rolle */
  prompt: z.string().min(1).max(160),
});
export type Perspective = z.infer<typeof PerspectiveSchema>;

/**
 * Diskussionsimpulse für den Gruppenmodus (und „Zum Weiterdenken“ solo). Offen und neutral
 * formulieren (Beutelsbacher Konsens) – keine Suggestivfragen.
 */
export const ThesisDiscussionSchema = z.object({
  questions: z.array(z.string().min(5).max(140)).min(1).max(3),
  perspectives: z.array(PerspectiveSchema).min(2).max(4).optional(),
});
export type ThesisDiscussion = z.infer<typeof ThesisDiscussionSchema>;

export const ThesisSchema = z.object({
  id,
  topic: id,
  statement: z.string().min(10),
  /**
   * Kernthese: wird im Express-Modus und im Gruppenmodus (Standard) verwendet.
   * Pro Thema mindestens eine; ausgewählt nach Trennschärfe.
   */
  core: z.boolean().default(false),
  /** Kurze, neutrale Hintergrunderklärung */
  explainer: z.string(),
  pro: z.array(ThesisArgumentSchema).min(1),
  contra: z.array(ThesisArgumentSchema).min(1),
  sources: z.array(id).default([]),
  /** Optionale Leitfragen/Rollenkarten für die Diskussion */
  discussion: ThesisDiscussionSchema.optional(),
});
export type Thesis = z.infer<typeof ThesisSchema>;

const quizBase = {
  id,
  topic: id,
  question: z.string(),
  explanation: z.string(),
  source: id,
  /** Zeitlimit im Gruppenmodus (Sekunden) */
  time_limit: z.number().int().min(5).max(120).default(20),
};

export const ChoiceQuizSchema = z.object({
  type: z.literal('choice'),
  ...quizBase,
  options: z.array(z.string()).min(2).max(4),
  correct: z.number().int().min(0),
});

export const EstimateQuizSchema = z.object({
  type: z.literal('estimate'),
  ...quizBase,
  answer: z.number(),
  min: z.number(),
  max: z.number(),
  step: z.number().positive().default(1),
  unit: z.string().default(''),
  /** Abweichung, bis zu der volle Punkte vergeben werden */
  tolerance: z.number().nonnegative(),
});

export const QuizSchema = z.discriminatedUnion('type', [ChoiceQuizSchema, EstimateQuizSchema]);
export type Quiz = z.infer<typeof QuizSchema>;

/* ------------------------------------------------------------------ */
/* Positionen & Abstimmungen                                           */
/* ------------------------------------------------------------------ */

export const ProgramPositionValue = z.enum(['agree', 'neutral', 'disagree', 'no_statement']);
export type ProgramPositionValue = z.infer<typeof ProgramPositionValue>;

export const ProgramPositionSchema = z.object({
  party: id,
  position: ProgramPositionValue,
  justification: z.string(),
  source: id,
  last_updated: isoDate,
});
export type ProgramPosition = z.infer<typeof ProgramPositionSchema>;

export const VoteLinkSchema = z.object({
  vote: id,
  /** same: Ja-Stimme = Zustimmung zur These; inverse: Ja-Stimme = Ablehnung der These */
  polarity: z.enum(['same', 'inverse']),
});

export const PositionsSchema = z.object({
  thesis: id,
  program: z.array(ProgramPositionSchema),
  votes: z.array(VoteLinkSchema).default([]),
});
export type Positions = z.infer<typeof PositionsSchema>;

export const VoteResultSchema = z.object({
  yes: z.number().int().nonnegative(),
  no: z.number().int().nonnegative(),
  abstain: z.number().int().nonnegative(),
  absent: z.number().int().nonnegative().default(0),
});
export type VoteResult = z.infer<typeof VoteResultSchema>;

/** Namentliche Abstimmung im Bundestag (z. B. via abgeordnetenwatch.de importiert) */
export const VoteSchema = z.object({
  id,
  title: z.string(),
  date: isoDate,
  url: z.url().optional(),
  source: id,
  /** Ergebnis je Partei/Fraktion (Schlüssel = Party-ID). Fehlende Partei = nicht im Parlament. */
  results: z.record(z.string(), VoteResultSchema),
});
export type Vote = z.infer<typeof VoteSchema>;

/* ------------------------------------------------------------------ */
/* Einfache Sprache (optionale Textfassungen je Thema)                 */
/* ------------------------------------------------------------------ */

/**
 * Vereinfachte Textfassung einer Intro-Szene. Nur Textfelder; welche Felder erlaubt sind,
 * hängt vom Szenentyp ab (wird in `validateBundle` geprüft). Zahlen, Quellen, Diagrammdaten
 * und die Einordnung (`kind`) bleiben immer die des Originals.
 */
export const EasySceneSchema = z.object({
  /** 0-basierter Index in `topic.intro.scenes` */
  scene: z.number().int().nonnegative(),
  title: z.string().min(1).optional(),
  subtitle: z.string().min(1).optional(),
  heading: z.string().min(1).optional(),
  text: z.string().min(1).optional(),
  label: z.string().min(1).optional(),
  narration: z.string().min(1).optional(),
  items: z.array(z.object({ label: z.string().min(1), text: z.string().min(1) })).optional(),
});
export type EasyScene = z.infer<typeof EasySceneSchema>;

/**
 * Vereinfachte These. WICHTIG: gleiche Aussage und gleiche Richtung wie das Original –
 * die Antworten werden mit denselben Parteipositionen verglichen.
 */
export const EasyThesisSchema = z.object({
  id,
  statement: z.string().min(10),
  explainer: z.string().min(1).optional(),
  /** Gleiche Anzahl wie im Original; Quelle/Einordnung bleiben die des Originals. */
  pro: z.array(ThesisArgumentSchema).min(1).optional(),
  contra: z.array(ThesisArgumentSchema).min(1).optional(),
  /** Leitfragen/Rollen in Einfacher Sprache (gleiche Anzahl wie im Original) */
  discussion: z
    .object({
      questions: z.array(z.string().min(5).max(140)).min(1).max(3).optional(),
      perspectives: z.array(PerspectiveSchema).min(2).max(4).optional(),
    })
    .optional(),
});
export type EasyThesis = z.infer<typeof EasyThesisSchema>;

/** Vereinfachte Wissensfrage (Antwortoptionen: gleiche Anzahl und Reihenfolge wie das Original). */
export const EasyQuizSchema = z.object({
  id,
  question: z.string().min(1),
  explanation: z.string().min(1).optional(),
  options: z.array(z.string().min(1)).min(2).max(4).optional(),
  unit: z.string().optional(),
});
export type EasyQuiz = z.infer<typeof EasyQuizSchema>;

/** Einfache Sprache für ein Thema (Datei `easy/<thema>.yaml`). Fehlende Texte → Original. */
export const EasyTopicSchema = z.object({
  topic: id,
  title: z.string().min(1).optional(),
  subtitle: z.string().min(1).optional(),
  scenes: z.array(EasySceneSchema).default([]),
  theses: z.array(EasyThesisSchema).default([]),
  quiz: z.array(EasyQuizSchema).default([]),
});
export type EasyTopic = z.infer<typeof EasyTopicSchema>;

/* ------------------------------------------------------------------ */
/* Bundle                                                              */
/* ------------------------------------------------------------------ */

export const ContentBundleSchema = z.object({
  pack: PackSchema,
  parties: z.array(PartySchema),
  fighters: z.array(FighterSchema),
  topics: z.array(TopicSchema),
  theses: z.array(ThesisSchema),
  quiz: z.array(QuizSchema),
  positions: z.array(PositionsSchema),
  votes: z.array(VoteSchema),
  sources: z.array(SourceSchema),
  /** Showdown-Kommentar (optional; ohne → Standardtexte im Code) */
  commentary: CommentarySchema.optional(),
  /** Einfache Sprache je Thema (optional) */
  easy: z.array(EasyTopicSchema).default([]),
  /** Build-Zeitpunkt (ISO) */
  built_at: z.string(),
});
export type ContentBundle = z.infer<typeof ContentBundleSchema>;

/* ------------------------------------------------------------------ */
/* Antworten (geteilt von Frontend, Matching & Server)                 */
/* ------------------------------------------------------------------ */

/** +2 stimme voll zu … −2 stimme überhaupt nicht zu; null = übersprungen */
export const AnswerValue = z.union([
  z.literal(2),
  z.literal(1),
  z.literal(0),
  z.literal(-1),
  z.literal(-2),
]);
export type AnswerValue = z.infer<typeof AnswerValue>;

export const ANSWER_OPTIONS: ReadonlyArray<{ value: AnswerValue; label: string; short: string }> = [
  { value: 2, label: 'Stimme voll zu', short: 'Voll' },
  { value: 1, label: 'Stimme eher zu', short: 'Eher ja' },
  { value: 0, label: 'Neutral / Unentschieden', short: 'Neutral' },
  { value: -1, label: 'Stimme eher nicht zu', short: 'Eher nein' },
  { value: -2, label: 'Stimme überhaupt nicht zu', short: 'Gar nicht' },
];

/** Antworten eines Nutzers: thesisId → Wert oder null (übersprungen) */
export type Answers = Record<string, AnswerValue | null>;

/** Themen, die der Nutzer als besonders wichtig markiert hat (doppelte Gewichtung) */
export type TopicWeights = Record<string, boolean>;

export * from './validate.ts';
export * from './discrimination.ts';
export * from './easy.ts';
