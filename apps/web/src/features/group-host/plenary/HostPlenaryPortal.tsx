/**
 * Portal-Rahmen für die 3D-Overlays des Hosts (Wahlkampf-Einzug, Abschluss, Auswertung).
 *
 * Wird an `<body>` portalt, weil `#main` in 3D `will-change: transform` trägt und
 * `position: fixed` sonst darauf bezogen würde. Die eigene Shell liegt über der
 * 3D-Welt, aber unter der festen Host-Leiste (`--wk-host-bar-h`/`.wk-host-bar`).
 * `hideDuringTravel` ergänzt `wk-overlay-root`, damit die Panels während der
 * Kamerafahrt ausgeblendet bleiben und erst nach Ankunft einblenden.
 */
import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { cx } from '../../../ui';

export function HostPlenaryPortal({
  children,
  className,
  phase,
  hideDuringTravel = false,
}: {
  children: ReactNode;
  className?: string;
  phase: 'showdown' | 'summary';
  hideDuringTravel?: boolean;
}) {
  // Höhe des Entwurfs-Hinweises oben als CSS-Variable (Panels starten darunter).
  useEffect(() => {
    const root = document.documentElement;
    const measure = () => {
      const banner = document.querySelector<HTMLElement>('#root > [role="note"]');
      const h = banner ? banner.getBoundingClientRect().height : 0;
      root.style.setProperty('--wk-host-banner-h', `${Math.max(0, Math.round(h))}px`);
    };
    measure();
    const raf = requestAnimationFrame(measure);
    window.addEventListener('resize', measure);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', measure);
      root.style.removeProperty('--wk-host-banner-h');
    };
  }, []);

  if (typeof document === 'undefined') return null;
  return createPortal(
    <div
      className={cx(
        'wk-host-plenary-shell',
        hideDuringTravel && 'wk-overlay-root',
        className,
      )}
      data-host-phase={phase}
    >
      {children}
    </div>,
    document.body,
  );
}
