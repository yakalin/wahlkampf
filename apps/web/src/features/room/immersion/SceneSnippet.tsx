/**
 * Kompakte Darstellung einer vorhandenen Intro-Szene in der Hotspot-Sprechblase.
 * Verwendet ausschließlich Inhalte aus dem Content-Pack (inkl. Quelle/Kennzeichnung).
 */
import type { Scene } from '@wk/content-schema';
import { KindBadge, SourceRef } from '../../../ui';

function formatValue(n: number): string {
  return n.toLocaleString('de-DE', { maximumFractionDigits: 2 });
}

export function SceneSnippet({ scene }: { scene: Scene }) {
  switch (scene.type) {
    case 'title':
      return (
        <div>
          <p className="font-display text-2xl uppercase leading-tight tracking-wide text-ink">
            {scene.title}
          </p>
          {scene.subtitle && <p className="mt-1 text-sm text-muted">{scene.subtitle}</p>}
        </div>
      );

    case 'text':
      return (
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <KindBadge kind={scene.kind} />
            {scene.heading && (
              <p className="font-display text-xl uppercase leading-none tracking-wide text-ink">
                {scene.heading}
              </p>
            )}
          </div>
          <p className="mt-2 text-sm leading-relaxed text-ink/90">{scene.text}</p>
          {scene.source && <SourceRef id={scene.source} className="mt-2 inline-block" />}
        </div>
      );

    case 'stat':
      return (
        <div>
          <KindBadge kind={scene.kind} />
          <p
            className="mt-2 font-display text-4xl leading-none tracking-wide"
            style={{ color: 'color-mix(in srgb, var(--topic) 72%, #1a140e)' }}
          >
            {scene.value}
          </p>
          <p className="mt-2 text-sm leading-snug text-ink/90">{scene.label}</p>
          <SourceRef id={scene.source} className="mt-2 inline-block" />
        </div>
      );

    case 'chart': {
      const max = Math.max(...scene.data.map((d) => d.value), 1);
      return (
        <div>
          <p className="font-display text-xl uppercase leading-tight tracking-wide text-ink">
            {scene.title}
          </p>
          {scene.unit && <p className="text-xs font-semibold text-muted">{scene.unit}</p>}
          <ul className="mt-2.5 space-y-1.5" aria-label={scene.title}>
            {scene.data.map((d) => {
              const pct = Math.max(4, Math.round((d.value / max) * 100));
              return (
                <li key={d.label} className="flex items-center gap-2 text-xs">
                  <span className="w-10 shrink-0 font-semibold text-muted">{d.label}</span>
                  <span
                    aria-hidden="true"
                    className="relative h-3 flex-1 overflow-hidden rounded-full border border-ink/40 bg-surface-2"
                  >
                    <span
                      className="block h-full rounded-full"
                      style={{
                        width: `${pct}%`,
                        background: 'color-mix(in srgb, var(--topic) 78%, #1a140e)',
                      }}
                    />
                  </span>
                  <span className="w-28 shrink-0 text-right font-semibold tabular-nums text-ink">
                    {formatValue(d.value)}
                    {scene.unit ? ` ${scene.unit}` : ''}
                  </span>
                </li>
              );
            })}
          </ul>
          <SourceRef id={scene.source} className="mt-2 inline-block" />
        </div>
      );
    }

    case 'positions':
      return (
        <div>
          <p className="font-display text-xl uppercase leading-tight tracking-wide text-ink">
            {scene.heading}
          </p>
          <ul className="mt-2.5 space-y-2">
            {scene.items.map((item, i) => (
              <li
                key={`${item.label}-${i}`}
                className="rounded-xl border-2 border-ink/20 bg-surface-2/70 px-3 py-2"
              >
                <p
                  className="text-xs font-bold uppercase tracking-[0.1em]"
                  style={{ color: 'color-mix(in srgb, var(--topic) 68%, #1a140e)' }}
                >
                  {item.label}
                </p>
                <p className="mt-0.5 text-sm leading-snug text-ink/90">{item.text}</p>
              </li>
            ))}
          </ul>
        </div>
      );
  }
}
