/**
 * Link innerhalb der 3D-Tour: löst bei aktivem 3D eine choreografierte Kamerafahrt aus
 * (Overlay aus → Fahrt → Route/Overlay ein). Im 2D-Fallback ein normaler Router-Link.
 */
import type { AnchorHTMLAttributes, MouseEvent, ReactNode } from 'react';
import { cx } from '../../ui';
import { Link } from 'react-router';
import { useTravelNavigate } from './transition';
import { useWorld, type Station } from './store';

/** Leitet aus einem Tour-Pfad die zugehörige Kamera-Station ab. */
export function stationForPath(path: string): Station | null {
  const [p, q] = path.split('?');
  if (!p) return null;
  if (p === '/') return { kind: 'entrance' };
  if (p === '/tour') return { kind: 'hall' };
  const room = /^\/raum\/([^/]+)$/.exec(p);
  if (room && room[1]) return { kind: 'room', topicId: decodeURIComponent(room[1]) };
  if (p === '/plenarsaal') {
    const replay = new URLSearchParams(q ?? '').get('replay') === '1';
    return { kind: 'plenary', view: replay ? 'arena' : 'arrival' };
  }
  if (p === '/ergebnis') return { kind: 'plenary', view: 'board' };
  return null;
}

export interface TravelLinkProps extends Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> {
  to: string;
  station?: Station;
  children: ReactNode;
}

export function TravelLink({ to, station, onClick, children, ...rest }: TravelLinkProps) {
  const worldOn = useWorld((s) => s.enabled);
  const travelTo = useTravelNavigate();
  const target = station ?? stationForPath(to);

  const handleClick = (e: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(e);
    if (e.defaultPrevented) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    if (!worldOn || !target) return;
    e.preventDefault();
    travelTo(to, target);
  };

  return (
    <Link to={to} onClick={handleClick} {...rest}>
      {children}
    </Link>
  );
}

/** Wie ButtonLink aus ui/index.tsx, aber mit choreografierter Kamerafahrt. */
export function TravelButtonLink({
  to,
  station,
  variant = 'primary',
  size = 'md',
  className,
  children,
}: {
  to: string;
  station?: Station;
  variant?: 'primary' | 'secondary' | 'ghost';
  size?: 'md' | 'lg';
  className?: string;
  children: ReactNode;
}) {
  return (
    <TravelLink
      to={to}
      station={station}
      className={cx(
        'inline-flex items-center justify-center gap-2 rounded-full font-semibold transition active:scale-[0.98]',
        size === 'lg' ? 'px-8 py-4 text-lg' : 'px-5 py-2.5',
        variant === 'primary' && 'bg-accent text-accent-ink hover:brightness-110 shadow-[0_0_30px_-5px] shadow-accent/50',
        variant === 'secondary' && 'bg-surface-2 text-ink ring-1 ring-line hover:bg-white/15',
        variant === 'ghost' && 'text-muted hover:text-ink',
        className,
      )}
    >
      {children}
    </TravelLink>
  );
}
