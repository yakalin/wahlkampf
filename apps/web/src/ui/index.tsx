/**
 * Gemeinsame UI-Bausteine im Comic-/Pop-Art-Stil („Wahlkampf“).
 * Features dürfen eigene Komponenten in ihrem Ordner anlegen,
 * sollen aber diese Basis-Bausteine für ein einheitliches Erscheinungsbild nutzen.
 */
import { type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Link } from 'react-router';
import { ANSWER_OPTIONS, type AnswerValue, type ContentKind } from '@wk/content-schema';
import { useContent } from '../lib/content';

export const cx = (...xs: Array<string | false | null | undefined>) => xs.filter(Boolean).join(' ');

/* ------------------------------------------------------------------ */

type ButtonVariant = 'primary' | 'secondary' | 'ghost';
const BUTTON_VARIANT: Record<ButtonVariant, string> = {
  primary: 'wk-btn-primary',
  secondary: 'wk-btn-secondary',
  ghost: 'wk-btn-ghost',
};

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
        'wk-btn inline-flex items-center justify-center gap-2 rounded-xl font-bold tracking-wide transition',
        'disabled:cursor-not-allowed disabled:opacity-40',
        size === 'lg' ? 'px-7 py-3.5 text-base sm:text-lg' : 'px-5 py-2.5 text-sm',
        BUTTON_VARIANT[variant],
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
        'wk-btn inline-flex items-center justify-center gap-2 rounded-xl font-bold tracking-wide transition',
        size === 'lg' ? 'px-7 py-3.5 text-base sm:text-lg' : 'px-5 py-2.5 text-sm',
        BUTTON_VARIANT[variant],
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
    <div className={cx('wk-card rounded-[var(--radius-card)] p-6', className)}>{children}</div>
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
      <a
        href="#main"
        className="sr-only-focusable fixed left-4 top-4 z-50 rounded-lg border-2 border-[#1a140e] bg-[#ffd43b] px-4 py-2 text-sm font-bold text-[#1a140e] shadow-[3px_3px_0_0_#1a140e]"
      >
        Zum Inhalt springen
      </a>
      {!bare && (
        <header className="relative">
          <div aria-hidden="true" className="wk-tape h-2.5 w-full border-b-2 border-ink" />
          <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 py-3.5">
            <Link
              to="/"
              className="group inline-flex items-center gap-3"
              aria-label="Wahlkampf – zur Startseite"
            >
              <span className="wk-burst h-9 w-9 rotate-[-8deg] text-sm sm:h-10 sm:w-10" aria-hidden="true">
                W!
              </span>
              <span className="font-display text-3xl font-normal uppercase leading-none tracking-[0.04em] text-ink group-hover:text-accent sm:text-4xl">
                Wahlkampf<span className="text-accent">!</span>
              </span>
              <span className="hidden text-[0.68rem] font-bold uppercase tracking-[0.2em] text-muted sm:inline">
                Politik erleben
              </span>
            </Link>
            <nav
              aria-label="Hauptnavigation"
              className="flex items-center gap-2 text-[0.7rem] font-bold uppercase tracking-[0.12em] sm:gap-2.5 sm:text-xs"
            >
              <Link
                className="rounded-full border-2 border-ink bg-surface px-3.5 py-1.5 text-ink shadow-[2px_2px_0_0_var(--color-ink)] transition-[transform,box-shadow,background-color] hover:-translate-y-0.5 hover:bg-surface-2 hover:shadow-[4px_4px_0_0_var(--color-ink)]"
                to="/tour"
              >
                Rundgang
              </Link>
              <Link
                className="rounded-full border-2 border-[#1a140e] bg-pop-yellow px-3.5 py-1.5 text-[#1a140e] shadow-[2px_2px_0_0_#1a140e] transition-[transform,box-shadow] hover:-translate-y-0.5 hover:shadow-[4px_4px_0_0_#1a140e]"
                to="/join"
              >
                Beitreten
              </Link>
            </nav>
          </div>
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
    <footer className="mt-16 border-t-[3px] border-ink bg-bg-2 px-5 pb-8 pt-6 text-sm text-muted">
      <div className="mx-auto flex max-w-7xl flex-wrap items-start justify-between gap-x-8 gap-y-5">
        <div>
          <p className="font-display text-2xl uppercase leading-none tracking-[0.04em] text-ink">
            Wahlkampf<span className="text-accent">!</span>
          </p>
          <p className="mt-1.5 max-w-sm text-xs font-bold leading-relaxed text-muted">
            Ein Angebot zur politischen Orientierung – keine Wahlempfehlung.
          </p>
        </div>
        <nav
          aria-label="Informationen"
          className="flex flex-wrap gap-x-5 gap-y-2 text-[0.7rem] font-bold uppercase tracking-[0.14em]"
        >
          <Link className="underline decoration-2 underline-offset-4 hover:text-accent" to="/methodik">
            Methodik
          </Link>
          <Link className="underline decoration-2 underline-offset-4 hover:text-accent" to="/quellen">
            Quellen
          </Link>
          <Link className="underline decoration-2 underline-offset-4 hover:text-accent" to="/datenschutz">
            Datenschutz
          </Link>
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
      <div className="mb-1.5 flex justify-between gap-3 text-[0.68rem] font-bold uppercase tracking-[0.12em] text-muted">
        <span>{label}</span>
        <span className="tabular-nums text-ink">
          {value}/{max}
        </span>
      </div>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuenow={value}
        aria-valuemin={0}
        aria-valuemax={max}
        className="h-4 overflow-hidden rounded-full border-2 border-ink bg-surface"
      >
        <div
          className="h-full rounded-full border-r-2 border-ink bg-pop-yellow bg-[repeating-linear-gradient(-45deg,rgba(255,255,255,0.35)_0_5px,transparent_5px_10px)] transition-[width] duration-700"
          style={{ width: `${pct}%` }}
        />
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
  fact: 'text-kind-fact border-kind-fact bg-kind-fact/10',
  demand: 'text-kind-demand border-kind-demand bg-kind-demand/10',
  interpretation: 'text-kind-interpretation border-kind-interpretation bg-kind-interpretation/10',
  context: 'text-kind-context border-kind-context bg-kind-context/10',
};

/** Kennzeichnung, ob ein Inhalt Fakt, Forderung oder Einordnung ist. */
export function KindBadge({ kind }: { kind: ContentKind }) {
  return (
    <span
      className={cx(
        'inline-block rounded-md border-2 px-2 py-0.5 text-[0.66rem] font-bold uppercase tracking-[0.12em]',
        KIND_CLASS[kind],
      )}
    >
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
    <a
      href={s.url}
      target="_blank"
      rel="noreferrer"
      title={s.title}
      className={cx(
        'text-xs font-bold text-muted underline decoration-dotted decoration-2 underline-offset-2 hover:text-accent',
        className,
      )}
    >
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
                'min-h-14 rounded-xl px-3 py-3 text-sm font-bold transition',
                'disabled:opacity-50',
                selected
                  ? 'scale-[1.03] border-2 border-[#1a140e] text-[#1a140e] shadow-[4px_4px_0_0_#1a140e]'
                  : 'border-2 border-ink/35 bg-surface text-ink shadow-[2px_2px_0_0_rgba(26,20,14,0.25)] hover:-translate-y-0.5 hover:bg-surface-2 hover:shadow-[4px_4px_0_0_rgba(26,20,14,0.45)]',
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
            className={cx(
              'text-sm font-bold underline-offset-4 decoration-dotted hover:underline',
              value === null ? 'text-ink' : 'text-muted',
            )}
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
    <div
      role="note"
      className="border-b-[3px] border-[#1a140e] bg-pop-yellow px-4 py-1.5 text-center text-[0.68rem] font-bold uppercase tracking-[0.12em] text-[#1a140e]"
    >
      Entwurf: Die Inhalte sind noch nicht redaktionell geprüft und dienen nur zu Testzwecken.
    </div>
  );
}
