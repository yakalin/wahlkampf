import { useConnection } from '../../lib/socket';

/**
 * Globale Verbindungsanzeige. Erscheint als Statusbanner, sobald die Socket-Verbindung
 * getrennt ist oder wiederhergestellt wird.
 */
export function ConnectionBanner() {
  const status = useConnection((s) => s.status);
  if (status === 'connected') return null;

  const text =
    status === 'reconnecting'
      ? 'Verbindung wird wiederhergestellt …'
      : status === 'connecting'
        ? 'Verbinde mit dem Server …'
        : 'Keine Verbindung zum Server.';

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 top-3 z-50 flex justify-center px-4"
    >
      <div className="flex items-center gap-2 rounded-full bg-surface-2 px-5 py-2 text-sm font-semibold text-accent shadow-lg ring-1 ring-accent/50 backdrop-blur-md">
        <span
          aria-hidden="true"
          className="inline-block h-2.5 w-2.5 animate-pulse rounded-full bg-accent"
        />
        {text}
      </div>
    </div>
  );
}
