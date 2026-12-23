/**
 * Gemeinsame UI-Bausteine. Features dürfen eigene Komponenten in ihrem Ordner anlegen,
 * sollen aber diese Basis-Bausteine für ein einheitliches Erscheinungsbild nutzen.
 */
import { type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Link } from 'react-router';
import { ANSWER_OPTIONS, type AnswerValue, type ContentKind } from '@wk/content-schema';
import { useContent } from '../lib/content';

export const cx = (...xs: Array<string | false | null | undefined>) => xs.filter(Boolean).join(' ');

/* ------------------------------------------------------------------ */

type ButtonVariant = 'primary' | 'secondary' | 'ghost';
export function Button({
  variant = 'primary',
  size = 'md',
  className,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant; size?: 'md' | 'lg' }) {
  return (
    <button
      {...rest}
      className={cx(
        'inline-flex items-center justify-center gap-2 rounded-full font-semibold transition',
        'disabled:cursor-not-allowed disabled:opacity-40 active:scale-[0.98]',
        size === 'lg' ? 'px-8 py-4 text-lg' : 'px-5 py-2.5',
        variant === 'primary' && 'bg-accent text-accent-ink hover:brightness-110 shadow-[0_0_30px_-5px] shadow-accent/50',
        variant === 'secondary' && 'bg-surface-2 text-ink ring-1 ring-line hover:bg-white/15',
        variant === 'ghost' && 'text-muted hover:text-ink',
        className,
      )}
    />
  );
}

export function ButtonLink({
  to,
  variant = 'primary',
  size = 'md',
  className,
  children,
}: {
  to: string;
  variant?: ButtonVariant;
  size?: 'md' | 'lg';
  className?: string;
  children: ReactNode;
}) {
  return (
    <Link
      to={to}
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
    </Link>
  );
}

/* ------------------------------------------------------------------ */

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div className={cx('rounded-[var(--radius-card)] bg-surface p-6 ring-1 ring-line backdrop-blur-md', className)}>
      {children}
    </div>
  );
}

/* ------------------------------------------------------------------ */

/** Standard-Seitenrahmen mit Skip-Link, Kopf- und Fußzeile. */
export function Page({
  children,
  className,
  wide = false,
  bare = false,
}: {
  children: ReactNode;
  className?: string;
  wide?: boolean;
  /** ohne Header/Footer (z. B. Präsentationsansicht, Showdown) */
  bare?: boolean;
}) {
  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main" className="sr-only-focusable fixed left-4 top-4 z-50 rounded bg-accent px-4 py-2 text-accent-ink">
        Zum Inhalt springen
      </a>
      {!bare && (
        <header className="flex items-center justify-between px-5 py-4">
          <Link to="/" className="font-display text-xl font-semibold tracking-tight">
            Plenum<span className="text-accent">.</span>
          </Link>
          <nav aria-label="Hauptnavigation" className="flex gap-4 text-sm text-muted">
            <Link className="hover:text-ink" to="/tour">Rundgang</Link>
            <Link className="hover:text-ink" to="/join">Beitreten</Link>
          </nav>
        </header>
      )}
      <main id="main" className={cx('mx-auto w-full flex-1 px-5', wide ? 'max-w-7xl' : 'max-w-3xl', className)}>
        {children}
      </main>
      {!bare && <Footer />}
    </div>
  );
}

export function Footer() {
  return (
    <footer className="mt-16 border-t border-line px-5 py-6 text-sm text-muted">
      <div className="mx-auto flex max-w-7xl flex-wrap justify-between gap-4">
        <p>Ein Angebot zur politischen Orientierung – keine Wahlempfehlung.</p>
        <nav aria-label="Informationen" className="flex gap-4">
          <Link className="hover:text-ink" to="/methodik">Methodik</Link>
          <Link className="hover:text-ink" to="/quellen">Quellen</Link>
          <Link className="hover:text-ink" to="/datenschutz">Datenschutz</Link>
        </nav>
      </div>
    </footer>
  );
}

/* ------------------------------------------------------------------ */

export function ProgressBar({ value, max, label }: { value: number; max: number; label: string }) {
  const pct = max > 0 ? Math.round((value / max) * 100) : 0;
  return (
    <div>
      <div className="mb-1 flex justify-between text-xs text-muted">
        <span>{label}</span>
        <span>
          {value}/{max}
        </span>
      </div>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuenow={value}
        aria-valuemin={0}
        aria-valuemax={max}
        className="h-2 overflow-hidden rounded-full bg-surface-2"
      >
        <div className="h-full rounded-full bg-accent transition-[width] duration-700" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */

const KIND_LABEL: Record<ContentKind, string> = {
  fact: 'Fakt',
  demand: 'Forderung',
  interpretation: 'Einordnung',
  context: 'Hintergrund',
};
const KIND_CLASS: Record<ContentKind, string> = {
  fact: 'text-kind-fact ring-kind-fact/40',
  demand: 'text-kind-demand ring-kind-demand/40',
  interpretation: 'text-kind-interpretation ring-kind-interpretation/40',
  context: 'text-kind-context ring-kind-context/40',
};

/** Kennzeichnung, ob ein Inhalt Fakt, Forderung oder Einordnung ist. */
export function KindBadge({ kind }: { kind: ContentKind }) {
  return (
    <span className={cx('inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wider ring-1', KIND_CLASS[kind])}>
      {KIND_LABEL[kind]}
    </span>
  );
}

/** Quellenangabe zu einer Source-ID */
export function SourceRef({ id, className }: { id: string; className?: string }) {
  const { source } = useContent();
  const s = source(id);
  if (!s) return null;
  const text = `Quelle: ${s.publisher}${s.published ? `, ${s.published.slice(0, 4)}` : ''}`;
  return s.url ? (
    <a href={s.url} target="_blank" rel="noreferrer" title={s.title} className={cx('text-xs text-muted underline decoration-dotted hover:text-ink', className)}>
      {text}
    </a>
  ) : (
    <span title={s.title} className={cx('text-xs text-muted', className)}>
      {text}
    </span>
  );
}

/* ------------------------------------------------------------------ */

export const ANSWER_COLOR: Record<AnswerValue, string> = {
  2: 'var(--color-ans-p2)',
  1: 'var(--color-ans-p1)',
  0: 'var(--color-ans-0)',
  [-1]: 'var(--color-ans-m1)',
  [-2]: 'var(--color-ans-m2)',
} as Record<AnswerValue, string>;

/**
 * 5-stufige Antwortskala + "Überspringen". Wird im Solo- und Gruppenmodus verwendet.
 * Große Touch-Ziele (mobile-first), als Radiogruppe zugänglich.
 */
export function AnswerScale({
  value,
  onChange,
  disabled,
  allowSkip = true,
}: {
  value: AnswerValue | null | undefined;
  onChange: (v: AnswerValue | null) => void;
  disabled?: boolean;
  allowSkip?: boolean;
}) {
  return (
    <div>
      <div role="radiogroup" aria-label="Deine Position" className="grid gap-2 sm:grid-cols-5">
        {ANSWER_OPTIONS.map((o) => {
          const selected = value === o.value;
          return (
            <button
              key={o.value}
              type="button"
              role="radio"
              aria-checked={selected}
              disabled={disabled}
              onClick={() => onChange(o.value)}
              className={cx(
                'min-h-14 rounded-2xl px-3 py-3 text-sm font-semibold ring-1 transition',
                'disabled:opacity-50',
                selected ? 'scale-[1.03] text-bg ring-transparent' : 'bg-surface ring-line hover:bg-surface-2',
              )}
              style={selected ? { background: ANSWER_COLOR[o.value] } : undefined}
            >
              {o.label}
            </button>
          );
        })}
      </div>
      {allowSkip && (
        <div className="mt-3 text-center">
          <button
            type="button"
            disabled={disabled}
            onClick={() => onChange(null)}
            aria-pressed={value === null}
            className={cx('text-sm underline-offset-4 hover:underline', value === null ? 'text-ink' : 'text-muted')}
          >
            These überspringen
          </button>
        </div>
      )}
    </div>
  );
}

/** Hinweis bei nicht redaktionell geprüften Inhalten */
export function DraftBanner() {
  const { bundle } = useContent();
  if (bundle.pack.review_status !== 'draft') return null;
  return (
    <div role="note" className="bg-kind-demand/15 px-4 py-2 text-center text-sm text-kind-demand">
      Entwurf: Die Inhalte sind noch nicht redaktionell geprüft und dienen nur zu Testzwecken.
    </div>
  );
}
