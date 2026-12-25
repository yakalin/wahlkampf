import { useMemo, useState } from 'react';
import { estimateDurationSeconds, type SessionOptions } from '@wk/protocol';
import { useContent } from '../../lib/content';
import { Button, Card, cx } from '../../ui';
import { DISCUSSION_METHODS } from './discussionControl';
import { useHostStore } from './hostStore';

/** Zielkorridor des Gruppenmodus: 15–30 Minuten. */
const SESSION_TARGET_SECONDS = 30 * 60;

function ToggleRow({
  label,
  hint,
  checked,
  onChange,
  disabled,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <label
      className={cx(
        'flex cursor-pointer items-center justify-between gap-4 rounded-xl border-2 border-ink/35 bg-surface p-4 shadow-[3px_3px_0_0_rgba(26,20,14,0.16)] transition',
        !disabled && 'hover:border-ink/70 hover:bg-surface-2',
        disabled && 'cursor-not-allowed opacity-50',
      )}
    >
      <span>
        <span className="block font-semibold">{label}</span>
        {hint && <span className="mt-0.5 block text-sm text-muted">{hint}</span>}
      </span>
      <span className="relative inline-flex shrink-0">
        <input
          type="checkbox"
          className="peer sr-only"
          checked={checked}
          disabled={disabled}
          onChange={(e) => onChange(e.target.checked)}
        />
        <span
          aria-hidden="true"
          className="h-7 w-12 rounded-full border-2 border-ink/60 bg-bg-2 transition peer-checked:border-ink peer-checked:bg-accent peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-1 top-1 h-5 w-5 rounded-full bg-muted transition peer-checked:translate-x-5 peer-checked:bg-accent-ink"
        />
      </span>
    </label>
  );
}

export function HostSetup() {
  const { bundle, plainLanguageAvailable } = useContent();
  const create = useHostStore((s) => s.create);
  const creating = useHostStore((s) => s.creating);
  const error = useHostStore((s) => s.error);

  const allTopicIds = useMemo(() => bundle.topics.map((t) => t.id), [bundle.topics]);
  // Vorauswahl: pack.default_topics (hält die Standard-Session kurz, wenn das Pack viele Räume hat)
  const [selectedTopics, setSelectedTopics] = useState<Set<string>>(
    () => new Set(bundle.pack.default_topics?.filter((id) => allTopicIds.includes(id)) ?? allTopicIds),
  );
  const [thesisSet, setThesisSet] = useState<'core' | 'all'>('core');
  const [quiz, setQuiz] = useState(true);
  const [revote, setRevote] = useState(false);
  const [discussionSeconds, setDiscussionSeconds] = useState(60);
  const [discussion, setDiscussion] = useState(true);
  const [discussionMethod, setDiscussionMethod] =
    useState<SessionOptions['discussionMethod']>('open');
  const [plainLanguage, setPlainLanguage] = useState(false);
  const [minGroupSize, setMinGroupSize] = useState(5);
  const [fighterMode, setFighterMode] = useState<'person' | 'logo'>('person');

  const selectedTopicIds = useMemo(
    () => allTopicIds.filter((id) => selectedTopics.has(id)),
    [allTopicIds, selectedTopics],
  );

  const previewOptions = useMemo<SessionOptions>(
    () => ({
      minGroupSize,
      revote: discussion && revote,
      thesisSet,
      quiz,
      fighterMode,
      discussion,
      discussionSeconds,
      discussionMethod,
      plainLanguage,
      topics: selectedTopicIds,
    }),
    [
      minGroupSize,
      revote,
      thesisSet,
      quiz,
      fighterMode,
      discussion,
      discussionSeconds,
      discussionMethod,
      plainLanguage,
      selectedTopicIds,
    ],
  );

  const estimatedSeconds = useMemo(
    () => (selectedTopicIds.length === 0 ? 0 : estimateDurationSeconds(bundle, previewOptions)),
    [bundle, previewOptions, selectedTopicIds.length],
  );
  const estimatedMinutes = estimatedSeconds > 0 ? Math.max(1, Math.round(estimatedSeconds / 60)) : null;
  const tooLong = estimatedSeconds > SESSION_TARGET_SECONDS;

  const toggleTopic = (id: string) => {
    setSelectedTopics((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const createSession = async () => {
    await create(bundle.pack.id, previewOptions);
  };

  return (
    <div data-world-block className="mx-auto max-w-5xl py-8">
      <header className="mb-8 text-center">
        <p className="mb-2 inline-flex items-center gap-2 text-[0.68rem] font-bold uppercase tracking-[0.22em] text-accent">
          <span aria-hidden="true" className="wk-tape h-3 w-6 rounded-[2px]" />
          Gruppenmodus · Host · Ring frei
        </p>
        <h1 className="text-4xl font-normal uppercase leading-[0.96] tracking-wide md:text-5xl">
          Wahlkampf-Session einrichten
        </h1>
        <p className="mx-auto mt-4 max-w-2xl text-lg leading-relaxed text-muted">
          Du steuerst die Session auf diesem Bildschirm – vom ersten Gong bis zum Wahlkampf. Teilnehmende treten
          per Code oder QR-Code auf ihrem Smartphone bei.
        </p>
      </header>

      {error && (
        <div role="alert" className="mb-6 rounded-2xl bg-kind-demand/15 p-4 text-kind-demand ring-1 ring-kind-demand/40">
          {error}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[1.15fr_0.85fr]">
        <Card>
          <fieldset>
            <legend className="mb-1 text-xl font-semibold">Themen</legend>
            <p className="mb-4 text-sm text-muted">Wähle aus, welche Themenräume in der Session vorkommen.</p>
            <div className="grid gap-2 sm:grid-cols-2">
              {bundle.topics.map((t) => {
                const checked = selectedTopics.has(t.id);
                return (
                  <label
                    key={t.id}
                    className={cx(
                      'flex cursor-pointer items-start gap-3 rounded-xl border-2 p-4 transition',
                      checked
                        ? 'border-ink bg-surface-2 shadow-[3px_3px_0_0_var(--color-ink)]'
                        : 'border-ink/30 bg-surface hover:border-ink/60 hover:bg-surface-2',
                    )}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleTopic(t.id)}
                      className="mt-1 h-5 w-5 shrink-0 accent-[var(--color-accent)]"
                    />
                    <span>
                      <span className="flex items-center gap-2 font-semibold">
                        <span
                          aria-hidden="true"
                          className="inline-block h-3 w-3 rounded-full"
                          style={{ background: t.color }}
                        />
                        {t.title}
                      </span>
                      <span className="mt-1 block text-sm text-muted">{t.subtitle}</span>
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>
          {selectedTopics.size === 0 && (
            <p role="alert" className="mt-3 text-sm text-kind-demand">
              Bitte mindestens ein Thema auswählen.
            </p>
          )}
        </Card>

        <div className="space-y-6">
          <Card
            className={cx(
              'text-center',
              // deckend (liegt im 3D-Modus über der Welt)
              tooLong && 'bg-[color-mix(in_srgb,var(--color-kind-demand)_12%,var(--color-surface))]',
            )}
          >
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted">
              Geschätzte Dauer
            </p>
            <p
              className={cx(
                'mt-1 font-display text-5xl font-semibold tabular-nums',
                tooLong ? 'text-kind-demand' : 'text-accent',
              )}
              aria-live="polite"
            >
              {estimatedMinutes === null ? '–' : `≈ ${estimatedMinutes} min`}
            </p>
            <p className="mt-2 text-sm text-muted">
              Richtwert inkl. Moderationspuffer · Ziel: 15–30 Minuten
            </p>
            {tooLong && (
              <div
                role="alert"
                className="mt-4 rounded-xl border-2 border-kind-demand bg-surface p-4 text-left text-sm leading-relaxed text-kind-demand"
              >
                <p className="font-semibold">Diese Session dauert voraussichtlich länger als 30 Minuten.</p>
                <p className="mt-1">
                  Tipp: Wähle einzelne Räume ab, schalte die Zweitabstimmung (Revote) aus oder wähle die
                  Kernthesen.
                </p>
              </div>
            )}
          </Card>

          <Card className="space-y-3">
            <h2 className="text-xl font-semibold">Ablauf</h2>
            <fieldset>
              <legend className="mb-2 font-semibold">Thesen</legend>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { value: 'core', label: 'Kernthesen', hint: 'empfohlen · 2 pro Raum' },
                    { value: 'all', label: 'Alle Thesen', hint: 'ausführlich · länger' },
                  ] as const
                ).map((o) => (
                  <label
                    key={o.value}
                    className={cx(
                      'cursor-pointer rounded-xl border-2 p-3 text-center transition',
                      thesisSet === o.value
                        ? 'border-ink bg-accent text-accent-ink shadow-[3px_3px_0_0_var(--color-ink)]'
                        : 'border-ink/30 bg-surface hover:border-ink/60 hover:bg-surface-2',
                    )}
                  >
                    <input
                      type="radio"
                      name="thesis-set"
                      value={o.value}
                      checked={thesisSet === o.value}
                      onChange={() => setThesisSet(o.value)}
                      className="sr-only"
                    />
                    <span className="block font-semibold">
                      {o.label}
                      {o.value === 'core' ? ' (empfohlen)' : ''}
                    </span>
                    <span className="block text-xs opacity-80">{o.hint}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <ToggleRow
              label="Einfache Sprache"
              hint={
                plainLanguageAvailable
                  ? 'Kürzere Sätze, einfache Wörter – auf dem Beamer und allen Handys (auch später umschaltbar)'
                  : 'Für dieses Content-Paket noch nicht verfügbar'
              }
              checked={plainLanguageAvailable && plainLanguage}
              onChange={setPlainLanguage}
              disabled={!plainLanguageAvailable}
            />
            <ToggleRow
              label="Wissensfragen"
              hint="Fakten- und Schätzfragen mit Punkten und Rangliste (aus = direkt von der Einführung zu den Thesen)"
              checked={quiz}
              onChange={setQuiz}
            />
            <ToggleRow
              label="Zweitabstimmung (Revote)"
              hint={
                discussion
                  ? 'Nach der Diskussion noch einmal abstimmen – zeigt Meinungsänderungen'
                  : 'Nur mit Diskussionsrunden möglich'
              }
              checked={discussion && revote}
              onChange={setRevote}
              disabled={!discussion}
            />
            <div>
              <label htmlFor="discussion-seconds" className="mb-1 block font-semibold">
                Diskussionsrunden
              </label>
              <select
                id="discussion-seconds"
                value={discussion ? discussionSeconds : -1}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  if (v < 0) {
                    setDiscussion(false);
                  } else {
                    setDiscussion(true);
                    setDiscussionSeconds(v);
                  }
                }}
                className="w-full rounded-xl border-2 border-ink/55 bg-surface px-4 py-3 font-semibold text-ink focus:outline-accent"
              >
                <option value={-1}>Keine Diskussionsrunden</option>
                <option value={0}>Mit Diskussion, ohne Timer</option>
                <option value={60}>1 Minute</option>
                <option value={120}>2 Minuten</option>
                <option value={180}>3 Minuten</option>
                <option value={300}>5 Minuten</option>
              </select>
            </div>
            <fieldset disabled={!discussion} className={cx(!discussion && 'opacity-50')}>
              <legend className="mb-1 font-semibold">Diskussionsmethode</legend>
              <p className="mb-2 text-sm text-muted">
                Struktur der Diskussionsrunde – auch während der Session änderbar.
              </p>
              <div className="space-y-2">
                {DISCUSSION_METHODS.map((m) => {
                  const active = discussionMethod === m.value;
                  return (
                    <label
                      key={m.value}
                      className={cx(
                        'flex items-start gap-3 rounded-xl border-2 p-3 transition',
                        active
                          ? 'border-ink bg-surface-2 shadow-[3px_3px_0_0_var(--color-ink)]'
                          : 'border-ink/30 bg-surface hover:border-ink/60 hover:bg-surface-2',
                        !discussion ? 'cursor-not-allowed' : 'cursor-pointer',
                      )}
                    >
                      <input
                        type="radio"
                        name="discussion-method"
                        value={m.value}
                        checked={active}
                        onChange={() => setDiscussionMethod(m.value)}
                        className="mt-1 h-4 w-4 shrink-0 accent-[var(--color-accent)]"
                      />
                      <span>
                        <span className="block font-semibold">{m.label}</span>
                        <span className="mt-0.5 block text-sm text-muted">{m.hint}</span>
                        {m.roomHint && (
                          <span className="mt-1 block text-xs font-semibold text-kind-demand">
                            {m.roomHint}
                          </span>
                        )}
                      </span>
                    </label>
                  );
                })}
              </div>
            </fieldset>
          </Card>

          <Card className="space-y-5">
            <div>
              <div className="mb-1 flex items-baseline justify-between">
                <label htmlFor="min-group-size" className="font-semibold">
                  Mindestgruppengröße
                </label>
                <output htmlFor="min-group-size" className="font-display text-2xl font-semibold text-accent">
                  {minGroupSize}
                </output>
              </div>
              <p className="mb-3 text-sm text-muted">
                Verteilungen erscheinen erst ab dieser Anzahl an Antworten (k-Anonymität, 3–20).
              </p>
              <input
                id="min-group-size"
                type="range"
                min={3}
                max={20}
                step={1}
                value={minGroupSize}
                onChange={(e) => setMinGroupSize(Number(e.target.value))}
                className="w-full accent-[var(--color-accent)]"
              />
            </div>

            <fieldset>
              <legend className="mb-2 font-semibold">Wahlkampf-Figuren</legend>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { value: 'person', label: 'Personen', hint: 'stilisierte Figuren' },
                    { value: 'logo', label: 'Nur Logos', hint: 'neutrale Partei-Skins' },
                  ] as const
                ).map((o) => (
                  <label
                    key={o.value}
                    className={cx(
                      'cursor-pointer rounded-xl border-2 p-3 text-center transition',
                      fighterMode === o.value
                        ? 'border-ink bg-accent text-accent-ink shadow-[3px_3px_0_0_var(--color-ink)]'
                        : 'border-ink/30 bg-surface hover:border-ink/60 hover:bg-surface-2',
                    )}
                  >
                    <input
                      type="radio"
                      name="fighter-mode"
                      value={o.value}
                      checked={fighterMode === o.value}
                      onChange={() => setFighterMode(o.value)}
                      className="sr-only"
                    />
                    <span className="block font-semibold">{o.label}</span>
                    <span className="block text-xs opacity-80">{o.hint}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          </Card>
        </div>
      </div>

      <div className="mt-8 flex flex-col items-center gap-3">
        <Button
          size="lg"
          onClick={() => void createSession()}
          disabled={creating || selectedTopics.size === 0}
          className="min-w-64 text-xl"
        >
          {creating ? 'Session wird erstellt …' : 'Session erstellen'}
        </Button>
        <p className="text-sm text-muted">
          Inhalte: {bundle.pack.title} · Stand {bundle.pack.updated} · Keine Wahlempfehlung
        </p>
      </div>
    </div>
  );
}
