import { ButtonLink } from '../../ui';

export function HostEnded({ reason }: { reason: 'host-ended' | 'expired' | null }) {
  return (
    <div className="mx-auto flex max-w-3xl flex-col items-center py-20 text-center">
      <p className="text-lg font-semibold uppercase tracking-[0.2em] text-accent">Session beendet</p>
      <h1 className="mt-3 text-5xl font-semibold">Vielen Dank fürs Mitmachen!</h1>
      <p className="mt-4 max-w-xl text-xl text-muted">
        {reason === 'expired'
          ? 'Die Session ist wegen Inaktivität abgelaufen. Alle Antworten wurden aus dem Speicher gelöscht.'
          : 'Die Session wurde beendet. Alle gespeicherten Antworten wurden aus dem Speicher gelöscht.'}
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <a
          href="/host"
          className="inline-flex items-center justify-center rounded-full bg-accent px-7 py-3.5 text-lg font-semibold text-accent-ink transition hover:brightness-110"
        >
          Neue Session starten
        </a>
        <ButtonLink to="/" variant="secondary" size="lg">
          Zur Startseite
        </ButtonLink>
      </div>
    </div>
  );
}
