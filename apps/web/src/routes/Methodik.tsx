import { useState } from 'react';
import { Link } from 'react-router';
import type { AnswerValue } from '@wk/content-schema';
import { IMPORTANT_WEIGHT, MAX_POINTS_PER_THESIS, thesisPoints } from '@wk/matching';
import { useContent } from '../lib/content';
import { AnswerScale, Card, KindBadge, Page, cx } from '../ui';
import { formatDate, formatNumber, formatPercent, formatSigned } from '../features/results';

export default function Methodik() {
  const { bundle, parties } = useContent();

  const [userAnswer, setUserAnswer] = useState<AnswerValue>(2);
  const [partyValue, setPartyValue] = useState<number>(-1);
  const [weighted, setWeighted] = useState(false);

  const rawPoints = thesisPoints(userAnswer, partyValue);
  const weight = weighted ? IMPORTANT_WEIGHT : 1;
  const weightedPoints = rawPoints * weight;
  const maxPoints = MAX_POINTS_PER_THESIS * weight;
  const singlePercent = maxPoints > 0 ? (weightedPoints / maxPoints) * 100 : null;
  const difference = Math.abs(userAnswer - partyValue);

  return (
    <Page className="pb-16">
      <div className="mt-8">
        <p className="inline-flex items-center gap-2.5 text-[0.68rem] font-bold uppercase tracking-[0.22em] text-accent">
          <span aria-hidden="true" className="wk-tape h-3 w-6 rounded-[2px]" />
          Transparenz · Spielregeln
        </p>
        <h1 className="mt-2 text-5xl sm:text-6xl">Methodik</h1>
        <p className="mt-4 max-w-2xl text-lg leading-relaxed text-muted">
          Wie Wahlkampf die Übereinstimmung zwischen deinen Antworten und den Parteipositionen berechnet –
          nachvollziehbar, einheitlich für alle Parteien und ohne Wahlempfehlung.
        </p>
      </div>

      <Card className="mt-8">
        <h2 className="text-2xl">Kurzfassung</h2>
        <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-muted">
          <li>
            Deine Antwort auf der 5er-Skala liegt zwischen <strong className="text-ink">+2</strong> (stimme voll
            zu) und <strong className="text-ink">−2</strong> (stimme überhaupt nicht zu). Übersprungene Thesen
            zählen nicht.
          </li>
          <li>
            Jede Parteiposition wird auf eine Zahl zwischen <strong className="text-ink">−2</strong> und{' '}
            <strong className="text-ink">+2</strong> gebracht – aus dem Wahlprogramm oder aus namentlichen
            Abstimmungen.
          </li>
          <li>
            Für jede These gibt es <strong className="text-ink">4 − |deine Antwort − Parteiposition|</strong>{' '}
            Punkte (0 bis 4).
          </li>
          <li>Themen, die du als „wichtig“ markierst, zählen doppelt.</li>
          <li>
            Deine Übereinstimmung mit einer Partei ist <strong className="text-ink">Σ Punkte / Σ maximal mögliche
            Punkte × 100 %</strong>.
          </li>
        </ol>
      </Card>

      <Card className="mt-6">
        <h2 className="text-2xl">So wird gerechnet</h2>

        <div className="mt-5 space-y-5 text-sm">
          <section>
            <h3 className="text-lg">1. Deine Antwort (u)</h3>
            <p className="mt-1 text-muted">
              Du antwortest auf einer 5er-Skala: <strong className="text-ink">+2</strong> (stimme voll zu),{' '}
              <strong className="text-ink">+1</strong> (stimme eher zu), <strong className="text-ink">0</strong>{' '}
              (neutral / unentschieden), <strong className="text-ink">−1</strong> (stimme eher nicht zu),{' '}
              <strong className="text-ink">−2</strong> (stimme überhaupt nicht zu). Mit „These überspringen“
              fällt eine These komplett aus deinem Vergleich heraus – sie wird weder als Zustimmung noch als
              Ablehnung gewertet.
            </p>
          </section>

          <section>
            <h3 className="text-lg">2. Parteiposition (p)</h3>
            <p className="mt-1 text-muted">
              Je nach gewählter Grundlage wird die Position einer Partei zu einer These bestimmt:
            </p>
            <div className="mt-2 grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl bg-surface-2/60 p-4 ring-1 ring-line/70">
                <h4 className="font-semibold">Laut Wahlprogramm</h4>
                <ul className="mt-2 space-y-1 text-muted">
                  <li>
                    stimmt zu → <strong className="text-ink">+2</strong>
                  </li>
                  <li>
                    neutral → <strong className="text-ink">0</strong>
                  </li>
                  <li>
                    stimmt nicht zu → <strong className="text-ink">−2</strong>
                  </li>
                  <li>
                    keine Aussage im Programm (no_statement) → <strong className="text-ink">zählt nicht</strong>
                  </li>
                </ul>
              </div>
              <div className="rounded-xl bg-surface-2/60 p-4 ring-1 ring-line/70">
                <h4 className="font-semibold">Laut Abstimmungsverhalten im Bundestag</h4>
                <p className="mt-2 text-muted">
                  Aus dem Ergebnis einer namentlichen Abstimmung wird der Fraktionsanteil berechnet:
                </p>
                <p className="mt-2 rounded-lg bg-bg-2/60 px-3 py-2 font-mono text-xs text-ink">
                  p = (Ja − Nein) / (Ja + Nein + Enthaltung) × 2
                </p>
                <ul className="mt-2 space-y-1 text-muted">
                  <li>
                    Bereich <strong className="text-ink">−2 bis +2</strong>; nicht abgegebene Stimmen gehen nicht
                    in den Nenner ein.
                  </li>
                  <li>
                    <strong className="text-ink">Polarität:</strong> Bei „same“ bedeutet Ja-Stimme Zustimmung zur
                    These, bei „inverse“ bedeutet Ja-Stimme Ablehnung – das Vorzeichen wird entsprechend
                    umgedreht.
                  </li>
                  <li>
                    Mehrere Abstimmungen zu einer These werden <strong className="text-ink">gemittelt</strong>.
                    Gibt es keine verwertbaren Stimmen, zählt die Position nicht.
                  </li>
                </ul>
              </div>
            </div>
          </section>

          <section>
            <h3 className="text-lg">3. Punkte je These</h3>
            <p className="mt-1 text-muted">
              Für jede vergleichbare These gilt:
            </p>
            <p className="mt-2 rounded-lg bg-bg-2/60 px-3 py-2 font-mono text-xs text-ink">
              Punkte = 4 − |u − p|
            </p>
            <p className="mt-2 text-muted">
              Gleiche Position (u = p) ergibt <strong className="text-ink">4 Punkte</strong>, der größtmögliche
              Abstand von 4 (z. B. u = +2 und p = −2) ergibt <strong className="text-ink">0 Punkte</strong>.
              Zwischenwerte sind möglich, besonders bei Abstimmungsergebnissen.
            </p>
          </section>

          <section>
            <h3 className="text-lg">4. Gewichtung</h3>
            <p className="mt-1 text-muted">
              Wenn du ein Thema als „wichtig“ markierst, werden alle Punkte und alle Maximalpunkte der Thesen
              dieses Themas mit <strong className="text-ink">×2</strong> gewichtet. Es gibt keine versteckten
              Gewichte – nur deine eigene Auswahl. Im Gruppenmodus werden keine Gewichtungen verwendet.
            </p>
          </section>

          <section>
            <h3 className="text-lg">5. Prozentwert</h3>
            <p className="mt-1 text-muted">
              Übereinstimmung = <strong className="text-ink">Σ Punkte / Σ maximal mögliche Punkte × 100 %</strong>,
              gerundet auf eine Nachkommastelle. Maximalpunkte sind 4 pro These (bzw. 8 bei doppelter Gewichtung).
            </p>
          </section>

          <section>
            <h3 className="text-lg">6. Übersprungene Thesen und „keine Aussage“</h3>
            <p className="mt-1 text-muted">
              Übersprungene Thesen und Thesen, zu denen eine Partei keine Programmaussage oder keine verwertbaren
              Abstimmungsdaten hat, wandern weder in den Zähler noch in den Nenner. Sie werden nicht als
              Gegenposition bestraft. Dadurch kann die Zahl der verglichenen Thesen je Partei unterschiedlich
              sein – auf der Ergebnisseite steht deshalb bei jeder Partei „X von Y Thesen verglichen“. Bei
              mehreren Parteien im selben Thema werden die Prozentwerte je Thema genauso berechnet.
            </p>
          </section>

          <section>
            <h3 className="text-lg">7. Gruppenmodus</h3>
            <p className="mt-1 text-muted">
              Für die Gruppenauswertung wird zunächst für jede teilnehmende Person einzeln gerechnet. Angezeigt
              wird anschließend der Mittelwert dieser individuellen Prozentwerte je Partei und Thema – ohne
              Gewichtungen. Verteilungen erscheinen erst ab der eingestellten Mindestgruppengröße (Standard 5,
              mindestens 3), damit keine Einzelantworten erkennbar sind.
            </p>
          </section>
        </div>
      </Card>

      <Card className="mt-6">
        <h2 className="text-2xl">Rechenbeispiel zum Ausprobieren</h2>
        <p className="mt-1 text-sm text-muted">
          Wähle eine deiner Antworten und eine Parteiposition – die Formel rechnet live mit. Das Beispiel ist
          eine Spielwiese und keine Bewertung deiner Antwort.
        </p>

        <div className="mt-5 grid gap-6 md:grid-cols-2">
          <div>
            <h3 className="text-sm font-semibold">Deine Antwort (u)</h3>
            <div className="mt-2">
              <AnswerScale
                value={userAnswer}
                onChange={(v) => {
                  if (v !== null) setUserAnswer(v);
                }}
                allowSkip={false}
              />
            </div>

            <div className="mt-5">
              <label htmlFor="party-position" className="text-sm font-semibold">
                Parteiposition (p):{' '}
                <output htmlFor="party-position" className="font-mono tabular-nums text-accent">
                  {formatSigned(partyValue)}
                </output>
              </label>
              <input
                id="party-position"
                type="range"
                min={-2}
                max={2}
                step={0.1}
                value={partyValue}
                onChange={(e) => setPartyValue(Number(e.target.value))}
                aria-valuetext={`${formatNumber(partyValue)} von −2 bis +2`}
                className="mt-2 w-full accent-[var(--color-accent)]"
              />
              <div className="mt-1 flex justify-between text-xs text-muted" aria-hidden="true">
                <span>−2</span>
                <span>0</span>
                <span>+2</span>
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                {[
                  { label: 'Programm: stimmt zu (+2)', value: 2 },
                  { label: 'Programm: neutral (0)', value: 0 },
                  { label: 'Programm: stimmt nicht zu (−2)', value: -2 },
                ].map((preset) => (
                  <button
                    key={preset.value}
                    type="button"
                    onClick={() => setPartyValue(preset.value)}
                    aria-pressed={Math.abs(partyValue - preset.value) < 1e-9}
                    className={cx(
                      'rounded-full px-3 py-1 text-xs ring-1 transition',
                      Math.abs(partyValue - preset.value) < 1e-9
                        ? 'bg-accent font-semibold text-accent-ink ring-transparent'
                        : 'bg-surface-2 text-muted ring-line hover:text-ink',
                    )}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
              <p className="mt-2 text-xs text-muted">
                Programmwerte sind fest (+2 / 0 / −2); bei Abstimmungen sind Zwischenwerte wie −0,7 möglich.
              </p>
            </div>

            <label className="mt-4 flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={weighted}
                onChange={(e) => setWeighted(e.target.checked)}
                className="h-4 w-4 accent-[var(--color-accent)]"
              />
              Thema als wichtig gewichtet (×{IMPORTANT_WEIGHT})
            </label>
          </div>

          <div className="rounded-xl bg-surface-2/60 p-4 ring-1 ring-line/70" aria-live="polite">
            <h3 className="text-sm font-semibold">Ergebnis für diese eine These</h3>
            <dl className="mt-3 space-y-2 text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Abstand |u − p|</dt>
                <dd className="font-mono tabular-nums">
                  |{formatSigned(userAnswer)} − ({formatSigned(partyValue)})| = {formatNumber(difference)}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Punkte (4 − Abstand)</dt>
                <dd className="font-mono tabular-nums">
                  4 − {formatNumber(difference)} = {formatNumber(rawPoints)} von 4
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Mit Gewichtung ×{weight}</dt>
                <dd className="font-mono tabular-nums">
                  {formatNumber(weightedPoints)} von {formatNumber(maxPoints)} Punkten
                </dd>
              </div>
              <div className="flex justify-between gap-3 border-t border-line pt-2">
                <dt className="text-muted">Anteil</dt>
                <dd className="font-mono tabular-nums font-semibold">
                  {singlePercent === null ? '–' : formatPercent(singlePercent)}
                </dd>
              </div>
            </dl>
            {singlePercent !== null && (
              <div
                role="progressbar"
                aria-label="Anteil für dieses Beispiel"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(singlePercent)}
                className="mt-3 h-3 overflow-hidden rounded-full bg-bg-2 ring-1 ring-line"
              >
                <div
                  className="h-full rounded-full bg-ink/80 transition-[width] duration-300"
                  style={{ width: `${Math.max(0, Math.min(100, singlePercent))}%` }}
                />
              </div>
            )}
            <p className="mt-3 text-xs text-muted">
              Bei mehreren Thesen werden alle Punkte und Maximalpunkte summiert und erst am Ende ins Verhältnis
              gesetzt. Der Prozentwert einer einzelnen These ist deshalb nur ein Ausschnitt.
            </p>
          </div>
        </div>
      </Card>

      <Card className="mt-6">
        <h2 className="text-2xl">Welche Parteien sind enthalten?</h2>
        <p className="mt-2 text-sm text-muted">
          Aufgenommen wurden Parteien nach diesem veröffentlichten Kriterium:
        </p>
        <p className="mt-2 rounded-xl bg-surface-2/60 px-4 py-3 text-sm ring-1 ring-line/70">
          {bundle.pack.party_selection_criterion}
        </p>
        <ul className="mt-4 grid gap-2 sm:grid-cols-2">
          {parties.map((p) => (
            <li key={p.id} className="flex items-center gap-2 text-sm">
              <span
                aria-hidden="true"
                className="inline-block h-3 w-1.5 shrink-0 rounded-full"
                style={{ background: p.color }}
              />
              <span className="font-medium">{p.name}</span>
              <span className="text-muted">({p.short})</span>
            </li>
          ))}
        </ul>
      </Card>

      <Card className="mt-6">
        <h2 className="text-2xl">Neutralitätsgrundsätze</h2>
        <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-muted">
          <li>
            <strong className="text-ink">Keine Wahlempfehlung:</strong> Die Auswertung zeigt Übereinstimmungen,
            bewertet aber keine Partei und empfiehlt keine Wahlentscheidung. Auch die Sortierung der Ergebnisse
            ist nur eine Anzeigeoption.
          </li>
          <li>
            <strong className="text-ink">Gleiche Darstellung für alle:</strong> Alle Parteien werden mit
            demselben Verfahren und denselben Balken dargestellt; Parteifarben erscheinen nur als schmaler
            Akzent.
          </li>
          <li>
            <strong className="text-ink">Nachvollziehbare Quellen:</strong> Jede Programmposition nennt eine
            Quelle und einen Stand (last_updated); Abstimmungen verweisen auf ihr Abstimmungsergebnis. Alle
            Quellen sind unter <Link to="/quellen" className="underline decoration-dotted hover:text-ink">Quellen</Link>{' '}
            aufgeführt.
          </li>
          <li>
            <strong className="text-ink">Trennung von Aussagearten:</strong> Fakten, Forderungen und Einordnungen
            werden sichtbar gekennzeichnet (siehe unten) und nicht vermischt.
          </li>
          <li>
            <strong className="text-ink">Transparenz über den Stand:</strong> Ob Inhalte redaktionell geprüft oder
            noch ein Entwurf sind, wird offen angezeigt.
          </li>
          <li>
            <strong className="text-ink">Politische Bildung:</strong> Die Gestaltung orientiert sich an den
            Grundsätzen des Beutelsbacher Konsens – keine Überwältigung, offene Kontroversität, eigenständige
            Meinungsbildung.
          </li>
        </ul>
      </Card>

      <Card className="mt-6">
        <h2 className="text-2xl">Fakt, Forderung, Einordnung</h2>
        <p className="mt-1 text-sm text-muted">
          Inhalte in Wahlkampf tragen sichtbare Kennzeichnungen, damit du einschätzen kannst, was belegt ist und was
          eine politische Position darstellt:
        </p>
        <dl className="mt-4 grid gap-4 sm:grid-cols-2">
          <div className="rounded-xl bg-surface-2/60 p-4 ring-1 ring-line/70">
            <dt>
              <KindBadge kind="fact" />
            </dt>
            <dd className="mt-2 text-sm text-muted">
              Belegte Zahl oder überprüfbarer Sachverhalt mit Quellenangabe.
            </dd>
          </div>
          <div className="rounded-xl bg-surface-2/60 p-4 ring-1 ring-line/70">
            <dt>
              <KindBadge kind="demand" />
            </dt>
            <dd className="mt-2 text-sm text-muted">
              Politische Forderung oder Programmpunkt – als Forderung gekennzeichnet, nicht als Tatsache.
            </dd>
          </div>
          <div className="rounded-xl bg-surface-2/60 p-4 ring-1 ring-line/70">
            <dt>
              <KindBadge kind="interpretation" />
            </dt>
            <dd className="mt-2 text-sm text-muted">
              Deutung oder Einordnung, etwa zu erwarteten Folgen einer Maßnahme.
            </dd>
          </div>
          <div className="rounded-xl bg-surface-2/60 p-4 ring-1 ring-line/70">
            <dt>
              <KindBadge kind="context" />
            </dt>
            <dd className="mt-2 text-sm text-muted">
              Hintergrundinformation zur Einordnung, ohne Wertung.
            </dd>
          </div>
        </dl>
      </Card>

      <Card className="mt-6">
        <h2 className="text-2xl">Grenzen der Methode</h2>
        <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-muted">
          <li>
            <strong className="text-ink">Wahlprogramme sind Absichtserklärungen.</strong> Ob und wie eine Partei
            eine Forderung nach einer Wahl umsetzt, lässt sich daraus nicht sicher ableiten.
          </li>
          <li>
            <strong className="text-ink">Programm ist nicht Abstimmung.</strong> Abstimmungsverhalten im
            Bundestag kann vom Programm abweichen und unterliegt Fraktionsdisziplin und Koalitionslogik.
          </li>
          <li>
            <strong className="text-ink">Vereinfachung auf drei Stufen.</strong> Programmpositionen werden als
            zustimmen / neutral / ablehnen erfasst. Komplexe Programme und Zwischentöne gehen dabei verloren.
          </li>
          <li>
            <strong className="text-ink">Auswahl und Formulierung der Thesen</strong> beeinflussen das Ergebnis.
            Andere Thesen könnten andere Übereinstimmungen ergeben.
          </li>
          <li>
            <strong className="text-ink">Unterschiedliche Vergleichsbasis.</strong> Fehlende Aussagen oder
            Abstimmungsdaten werden nicht bestraft, können aber die Zahl der verglichenen Thesen je Partei
            verringern.
          </li>
          <li>
            <strong className="text-ink">Momentaufnahme.</strong> Die Inhalte haben einen festen Stand und sind
            keine Prognose künftiger Entscheidungen oder von Wahlergebnissen.
          </li>
        </ul>
      </Card>

      <Card className="mt-6">
        <h2 className="text-2xl">Der Wahlkampf</h2>
        <p className="mt-2 text-sm text-muted">
          Der Wahlkampf ist eine <strong className="text-ink">humorvolle Visualisierung</strong> deines Ergebnisses
          bzw. der Gruppenübereinstimmung – keine Prognose, keine Empfehlung und keine Aussage über künftige
          Politik. Die Choreografie wird deterministisch aus den berechneten Werten abgeleitet; in jeder Runde
          werden Thema und Prozentwerte eingeblendet. Die Lebensbalken zeigen die Übereinstimmung: Alle starten
          bei 100, und jede Themenrunde zieht den Anteil ab, der beim Thema an Übereinstimmung fehlt (gewichtet
          mit 100 − Themenwert). Nach der letzten Runde steht jeder Balken exakt auf dem gerundeten
          Gesamtergebnis; im Finale scheiden die Figuren in der Reihenfolge des Rankings aus. Alle Figuren haben denselben Animationsumfang, es werden
          keine Zitate erfunden, und ein „K.O.“ ist ein Wahlzettelregen ohne Gewaltdarstellung. Am Ende steht
          eine Tafel mit allen Prozentwerten und dem Hinweis „Visualisierung, keine Empfehlung“. Bei reduzierter
          Bewegung erscheint eine statische Ergebnisszene.
        </p>
      </Card>

      <Card className="mt-6">
        <h2 className="text-2xl">Stand und Prüfstatus</h2>
        <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs uppercase tracking-wider text-muted">Content-Pack</dt>
            <dd className="mt-0.5 font-medium">
              {bundle.pack.title} · {bundle.pack.election}
            </dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-wider text-muted">Stand der Inhalte</dt>
            <dd className="mt-0.5 font-medium">{formatDate(bundle.pack.updated)}</dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-wider text-muted">Redaktioneller Prüfstatus</dt>
            <dd className="mt-0.5 font-medium">
              {bundle.pack.review_status === 'reviewed'
                ? 'Redaktionell geprüft'
                : 'Entwurf – noch nicht redaktionell geprüft'}
            </dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-wider text-muted">Build der Inhalte</dt>
            <dd className="mt-0.5 font-medium">{formatDate(bundle.built_at)}</dd>
          </div>
        </dl>
        {bundle.pack.review_status === 'draft' && (
          <p role="note" className="mt-4 rounded-xl bg-kind-demand/15 px-4 py-3 text-sm ring-1 ring-kind-demand/40">
            Diese Inhalte sind ein Entwurf und wurden noch nicht redaktionell geprüft. Sie dienen derzeit nur zu
            Testzwecken.
          </p>
        )}
        <p className="mt-4 text-sm text-muted">
          Alle verwendeten Quellen mit Abrufdatum findest du unter{' '}
          <Link to="/quellen" className="underline decoration-dotted hover:text-ink">
            Quellen
          </Link>
          . Wie mit deinen Daten umgegangen wird, erklärt{' '}
          <Link to="/datenschutz" className="underline decoration-dotted hover:text-ink">
            Datenschutz
          </Link>
          .
        </p>
      </Card>
    </Page>
  );
}
