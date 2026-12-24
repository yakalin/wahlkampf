/**
 * HTML-Overlays der Satire-Sieger-Animationen: sichtbares „SATIRE“-Label und
 * Sprechblase mit Ausruf + Beleg. Wird sowohl im Showdown-Player als auch in der
 * Dev-Vorschau (/victory-preview.html) verwendet.
 */

export function SatireBadge({ show, subtle = false }: { show: boolean; subtle?: boolean }) {
  if (!show) return null;
  return (
    <div
      className="pointer-events-none absolute left-2 top-[21%] z-30 select-none sm:left-3"
      role="note"
      aria-label="Satire – überspitzte Darstellung"
    >
      <div
        className={[
          'inline-flex items-center gap-1 rounded-md border-2 border-[#0b1020] bg-accent px-2 py-1 font-arcade leading-none text-[#1a1405] shadow-[3px_3px_0_#0b1020]',
          subtle ? 'text-[0.5rem] opacity-90 sm:text-[0.56rem]' : 'text-[0.55rem] sm:text-[0.66rem]',
        ].join(' ')}
        style={{ transform: 'rotate(-2deg)' }}
      >
        <span aria-hidden="true">!</span>
        SATIRE
      </div>
    </div>
  );
}

export function ShoutBubble({
  shout,
  source,
  className = '',
}: {
  shout?: string | null;
  source?: string | null;
  className?: string;
}) {
  if (!shout) return null;
  return (
    <div
      className={`pointer-events-none absolute bottom-[13%] left-2 z-30 max-w-[min(48%,21rem)] sm:left-4 ${className}`}
      role="note"
      aria-label={`Ausruf (Satire): ${shout}`}
    >
      <div className="relative rounded-2xl border-2 border-[#0b1020] bg-[#fff8e7] px-3 py-2 text-left text-[#14203a] shadow-[4px_4px_0_rgba(8,16,31,0.55)]">
        <p className="text-sm font-extrabold leading-snug sm:text-lg lg:text-xl">{shout}</p>
        {source && (
          <p className="mt-1 border-t border-[#14203a]/15 pt-1 text-[0.55rem] leading-snug text-[#39445e] sm:text-[0.62rem]">
            <span className="font-semibold">Beleg:</span> {source}
          </p>
        )}
        <span
          aria-hidden="true"
          className="absolute -right-2 bottom-4 size-4 rotate-45 border-r-2 border-t-2 border-[#0b1020] bg-[#fff8e7]"
        />
      </div>
    </div>
  );
}
