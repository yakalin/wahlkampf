import { Link } from 'react-router';
import { Card, Page } from '../ui';
import { SoloResetButton } from '../features/results';

export default function Datenschutz() {
  return (
    <Page className="pb-16">
      <div className="mt-8">
        <p className="inline-flex items-center gap-2.5 text-[0.68rem] font-bold uppercase tracking-[0.22em] text-accent">
          <span aria-hidden="true" className="wk-tape h-3 w-6 rounded-[2px]" />
          Transparenz · Deine Daten
        </p>
        <h1 className="mt-2 text-5xl sm:text-6xl">Datenschutz</h1>
        <p className="mt-4 max-w-2xl text-lg leading-relaxed text-muted">
          Wahlkampf ist so gebaut, dass deine politischen Antworten möglichst wenig Spuren hinterlassen. Hier steht
          verständlich, was im Solo- und im Gruppenmodus mit deinen Daten passiert.
        </p>
      </div>

      <Card className="mt-8">
        <h2 className="text-2xl">Solo-Modus: nur lokal in deinem Browser</h2>
        <p className="mt-2 text-sm text-muted">
          Im Solo-Modus bleiben deine Antworten auf deinem Gerät. Sie werden ausschließlich im{' '}
          <strong className="text-ink">localStorage deines Browsers</strong> unter dem Schlüssel{' '}
          <code className="rounded bg-surface-2 px-1.5 py-0.5 font-mono text-xs text-ink">plenum-solo-v1</code>{' '}
          gespeichert und <strong className="text-ink">nie an einen Server übertragen</strong>.
        </p>
        <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-muted">
          <li>Gespeichert werden: deine Thesen-Antworten, als wichtig markierte Themen, abgeschlossene Themenräume, deine Quizpunkte und eine eventuell gewählte Tour-Reihenfolge.</li>
          <li>Die Auswertung wird vollständig in deinem Browser berechnet.</li>
          <li>Die Daten bleiben so lange gespeichert, bis du sie löschst, deine Browserdaten leerst oder den Speicher deines Browsers zurücksetzt.</li>
          <li>Du kannst sie jederzeit direkt hier oder auf der Ergebnisseite mit einem Klick löschen.</li>
        </ul>
        <div className="mt-4 rounded-xl bg-surface-2/60 p-4 ring-1 ring-line/70">
          <p className="text-sm font-semibold">Lokal gespeicherte Daten löschen</p>
          <p className="mt-1 text-xs text-muted">
            Entfernt deine Antworten, Gewichtungen und Quizpunkte aus diesem Browser. Das lässt sich nicht
            rückgängig machen.
          </p>
          <SoloResetButton className="mt-3" />
        </div>
      </Card>

      <Card className="mt-6">
        <h2 className="text-2xl">Gruppenmodus: nur im Arbeitsspeicher des Servers</h2>
        <p className="mt-2 text-sm text-muted">
          Im Gruppenmodus läuft eine Sitzung auf dem Server, damit Host und Teilnehmende gemeinsam durch die
          Themen gehen können. Dabei gilt:
        </p>
        <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-muted">
          <li>
            <strong className="text-ink">Keine Accounts:</strong> Für die Teilnahme brauchst du weder E-Mail-Adresse
            noch Passwort noch Klarnamen. Du wählst nur einen Nickname.
          </li>
          <li>
            <strong className="text-ink">Nur Arbeitsspeicher (RAM):</strong> Die Sitzungsdaten liegen ausschließlich
            im Arbeitsspeicher des Servers. Es gibt keine Datenbank und keine dauerhafte Speicherung deiner
            politischen Antworten.
          </li>
          <li>
            <strong className="text-ink">Nickname nicht mit Antworten verknüpft:</strong> Der Server verarbeitet
            Antworten unter einer zufälligen Teilnehmer-Kennung. Dein Nickname wird nie mit deinen Antworten
            verknüpft an andere Geräte oder den Host übertragen. Angezeigt werden nur zusammengefasste Werte.
          </li>
          <li>
            <strong className="text-ink">Mindestgruppengröße für Anzeigen:</strong> Verteilungen werden erst
            angezeigt, wenn mindestens <strong className="text-ink">k = 5</strong> Personen geantwortet haben
            (einstellbar, mindestens 3). Bei zu wenigen Antworten erscheint ein Hinweis statt der Verteilung, damit
            keine Einzelantworten erkennbar sind.
          </li>
          <li>
            <strong className="text-ink">Automatische Löschung:</strong> Eine Sitzung wird spätestens nach{' '}
            <strong className="text-ink">4 Stunden Inaktivität</strong> vollständig gelöscht. Beendet der Host die
            Sitzung, werden die Daten spätestens <strong className="text-ink">30 Minuten</strong> danach gelöscht.
          </li>
          <li>
            <strong className="text-ink">Keine Weitergabe:</strong> Die Daten werden nicht für Werbung, Profiling
            oder andere Zwecke ausgewertet und nicht an Dritte weitergegeben.
          </li>
        </ul>
      </Card>

      <Card className="mt-6">
        <h2 className="text-2xl">Keine Tracker, keine Cookies</h2>
        <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm text-muted">
          <li>Wahlkampf setzt <strong className="text-ink">keine Cookies</strong> für Tracking oder Werbung ein.</li>
          <li>Es gibt <strong className="text-ink">keine Analyse-, Statistik- oder Werbedienste</strong> Dritter und keine Social-Media-Plugins.</li>
          <li>Schriften und Programme werden aus demselben Angebot geladen; es werden keine externen Font- oder Skript-Dienste eingebunden.</li>
          <li>Technisch notwendige Speicherung im Browser beschränkt sich auf den oben beschriebenen localStorage (Solo-Modus) sowie einen Sitzungs-Token zur Wiederverbindung im Gruppenmodus.</li>
        </ul>
      </Card>

      <div
        role="note"
        className="mt-6 rounded-2xl bg-kind-demand/10 p-5 ring-1 ring-kind-demand/40"
      >
        <h2 className="text-2xl">Besonders geschützte Daten (Art. 9 DSGVO)</h2>
        <p className="mt-2 text-sm text-muted">
          Deine Antworten zu politischen Thesen lassen Rückschlüsse auf politische Meinungen und Überzeugungen
          zu. Solche Daten gehören zu den <strong className="text-ink">besonders geschützten personenbezogenen
          Daten</strong> nach Art. 9 DSGVO und dürfen nur unter engen Voraussetzungen verarbeitet werden.
        </p>
        <p className="mt-2 text-sm text-muted">
          Deshalb gilt bei Wahlkampf: Die Teilnahme ist freiwillig, es gibt keine Bewertung deiner Person und keine
          automatisierte Entscheidung über dich. Im Solo-Modus verlassen deine Antworten dein Gerät nicht. Im
          Gruppenmodus werden sie nur für die Dauer der Sitzung und nur zusammengefasst verarbeitet und danach
          automatisch gelöscht. Wie bei allen politischen Bildungsangeboten bleibt die Teilnahme ohne
          Konsequenzen, wenn du Fragen nicht beantwortest oder überspringst.
        </p>
      </div>

      <Card className="mt-6">
        <h2 className="text-2xl">Verantwortliche Stelle und Kontakt</h2>
        <div
          role="note"
          className="mt-3 rounded-xl bg-kind-demand/10 p-4 text-sm ring-1 ring-kind-demand/40"
        >
          <p className="font-semibold text-kind-demand">[PLATZHALTER] – vor Veröffentlichung ergänzen</p>
          <dl className="mt-2 grid gap-1.5 text-muted">
            <div>
              <dt className="inline font-semibold text-ink">Verantwortliche Stelle: </dt>
              <dd className="inline">[PLATZHALTER] Name und Anschrift der politischen Weiterbildungsakademie</dd>
            </div>
            <div>
              <dt className="inline font-semibold text-ink">Vertretungsberechtigte Person: </dt>
              <dd className="inline">[PLATZHALTER] Name und Funktion</dd>
            </div>
            <div>
              <dt className="inline font-semibold text-ink">Kontakt Datenschutz: </dt>
              <dd className="inline">[PLATZHALTER] E-Mail-Adresse und ggf. Telefon</dd>
            </div>
            <div>
              <dt className="inline font-semibold text-ink">Datenschutzbeauftragte/r: </dt>
              <dd className="inline">[PLATZHALTER] Name und Kontakt (falls erforderlich)</dd>
            </div>
            <div>
              <dt className="inline font-semibold text-ink">Hosting: </dt>
              <dd className="inline">[PLATZHALTER] Anbieter, Sitz und Serverstandort</dd>
            </div>
          </dl>
        </div>
        <p className="mt-3 text-sm text-muted">
          Nach der Ergänzung durch die verantwortliche Stelle kannst du dort Auskunft, Berichtigung, Löschung
          oder Einschränkung der Verarbeitung verlangen und dich bei der zuständigen Datenschutz-Aufsichtsbehörde
          beschweren. Da im Solo-Modus keine personenbezogenen Daten an den Server übertragen werden und im
          Gruppenmodus keine dauerhafte Speicherung stattfindet, gibt es in der Regel keine gespeicherten Daten,
          über die Auskunft erteilt werden könnte.
        </p>
      </Card>

      <Card className="mt-6">
        <h2 className="text-2xl">Weiterlesen</h2>
        <p className="mt-2 text-sm text-muted">
          Wie das Ergebnis berechnet wird, erklärt die{' '}
          <Link to="/methodik" className="underline decoration-dotted underline-offset-4 hover:text-ink">
            Methodik
          </Link>
          . Alle verwendeten Quellen stehen unter{' '}
          <Link to="/quellen" className="underline decoration-dotted underline-offset-4 hover:text-ink">
            Quellen
          </Link>
          .
        </p>
      </Card>
    </Page>
  );
}
