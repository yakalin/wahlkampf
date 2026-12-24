import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import * as QRCode from 'qrcode';
import type { PublicSessionState } from '@wk/protocol';
import { Button, Card, cx } from '../../ui';
import { useWorld } from '../world3d/store';
import { useHostStore } from './hostStore';

/** Beobachtet die globale 3D-Klasse (WorldCanvas setzt `html.wk-3d` bei aktiver Szene). */
function useHtml3d(): boolean {
  const [on, setOn] = useState(
    () => typeof document !== 'undefined' && document.documentElement.classList.contains('wk-3d'),
  );
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const el = document.documentElement;
    const update = () => setOn(el.classList.contains('wk-3d'));
    update();
    const obs = new MutationObserver(update);
    obs.observe(el, { attributes: true, attributeFilter: ['class'] });
    return () => obs.disconnect();
  }, []);
  return on;
}

function useWideViewport(): boolean {
  const [wide, setWide] = useState(
    () => typeof window !== 'undefined' && window.innerWidth >= 1024,
  );
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(min-width: 1024px)');
    const update = () => setWide(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);
  return wide;
}

function OptionSummary({ session }: { session: PublicSessionState }) {
  const opts = session.options;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold text-muted">
      <span>
        <strong className="text-ink">{opts.topics?.length ?? 'alle'}</strong> Themen
      </span>
      <span>Thesen: {opts.thesisSet === 'core' ? 'Kernthesen' : 'alle'}</span>
      <span>Wissensfragen: {opts.quiz ? 'an' : 'aus'}</span>
      <span>Zweitabstimmung: {opts.revote ? 'an' : 'aus'}</span>
      <span>Mindestgruppe: {opts.minGroupSize}</span>
      <span>
        Diskussion:{' '}
        {opts.discussion === false
          ? 'aus'
          : opts.discussionSeconds === 0
            ? 'ohne Timer'
            : `${Math.round(opts.discussionSeconds / 60)} Min.`}
      </span>
    </div>
  );
}

export function HostLobby({ session }: { session: PublicSessionState }) {
  const reduced = useReducedMotion() ?? false;
  const advance = useHostStore((s) => s.advance);
  const kick = useHostStore((s) => s.kick);
  const acting = useHostStore((s) => s.acting);
  const [qr, setQr] = useState<string | null>(null);
  const worldOn = useWorld((s) => s.enabled);
  const html3d = useHtml3d();
  const wide = useWideViewport();
  const show3d = worldOn && html3d && wide;

  const joinUrl = `${window.location.origin}/join/${session.code}`;

  useEffect(() => {
    let alive = true;
    setQr(null);
    QRCode.toDataURL(joinUrl, {
      width: 420,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#14110d', light: '#f6efe0' },
    })
      .then((url) => {
        if (alive) setQr(url);
      })
      .catch(() => {
        if (alive) setQr(null);
      });
    return () => {
      alive = false;
    };
  }, [joinUrl]);

  // In der 3D-Lobby liegen die Panels fest über der Szene → Seite nicht scrollen.
  useEffect(() => {
    if (!show3d) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [show3d]);

  const participants = session.participants;
  const connectedCount = participants.filter((p) => p.connected).length;
  const opts = session.options;

  const handleKick = (id: string, nickname: string) => {
    if (window.confirm(`„${nickname}“ wirklich aus der Session entfernen?`)) {
      void kick(id);
    }
  };

  if (show3d) {
    if (typeof document === 'undefined') return null;
    const overlay = (
      <div className="wk-host-lobby-3d pointer-events-none fixed inset-0 z-20">
        {/* Linke Spalte: Code + Teilnehmerliste */}
        <div className="absolute bottom-16 left-4 top-12 flex w-[244px] flex-col gap-3 2xl:w-[300px]">
          <div
            data-world-block
            className="wk-poster-panel pointer-events-auto relative rounded-[var(--radius-card)] px-4 pb-3.5 pt-4"
          >
            <span
              aria-hidden="true"
              className="wk-tape absolute -top-2 left-6 h-4 w-20 -rotate-2 rounded-[2px]"
            />
            <p className="text-[0.68rem] font-bold uppercase tracking-[0.24em] text-accent">
              Beitreten
            </p>
            <div
              className="mt-1 select-all text-center font-display text-[clamp(2.5rem,3.4vw,3.6rem)] font-normal uppercase leading-none tracking-[0.11em] text-ink"
              aria-label={`Session-Code: ${session.code.split('').join(' ')}`}
            >
              {session.code}
            </div>
            <p className="mt-2 break-all text-center text-[0.68rem] font-semibold leading-snug text-muted">
              {joinUrl}
            </p>
            <div className="mt-2.5 border-t-2 border-dashed border-ink/25 pt-2">
              <OptionSummary session={session} />
            </div>
          </div>

          <div
            data-world-block
            className="wk-poster-panel pointer-events-auto flex min-h-0 flex-1 flex-col rounded-[var(--radius-card)] p-4"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
              <h2 className="text-xl font-semibold leading-none">
                Teilnehmende{' '}
                <span className="text-accent" aria-live="polite">
                  {participants.length}
                </span>
                {connectedCount !== participants.length && (
                  <span className="ml-1.5 text-sm font-normal text-muted">
                    ({connectedCount} online)
                  </span>
                )}
              </h2>
            </div>
            <p className="mt-1.5 text-xs leading-snug text-muted">
              {participants.length === 0
                ? 'Noch niemand beigetreten – Code oder QR-Code warten auf die ersten Geräte.'
                : 'Name anklicken, um jemanden zu entfernen (mit Rückfrage).'}
            </p>
            {participants.length > 0 && (
              <ul
                className="mt-3 flex min-h-0 flex-1 flex-wrap content-start gap-2 overflow-y-auto pr-1"
                aria-label="Beigetretene Teilnehmende"
              >
                <AnimatePresence initial={false}>
                  {participants.map((p) => (
                    <motion.li
                      key={p.id}
                      layout={!reduced}
                      initial={reduced ? false : { opacity: 0, scale: 0.7, y: 8 }}
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      exit={reduced ? undefined : { opacity: 0, scale: 0.7 }}
                      transition={{ type: 'spring', stiffness: 420, damping: 28 }}
                    >
                      <button
                        type="button"
                        onClick={() => handleKick(p.id, p.nickname)}
                        title={`${p.nickname} entfernen`}
                        className={cx(
                          'inline-flex items-center gap-1.5 rounded-full border-2 px-3 py-1.5 text-sm font-bold transition hover:border-accent',
                          p.connected
                            ? 'border-ink bg-surface-2 text-ink shadow-[2px_2px_0_0_var(--color-ink)]'
                            : 'border-ink/40 bg-surface text-muted line-through',
                        )}
                      >
                        {!p.connected && (
                          <span
                            aria-hidden="true"
                            className="inline-block h-2 w-2 rounded-full bg-muted"
                          />
                        )}
                        {p.nickname}
                        <span aria-hidden="true" className="text-xs text-muted">
                          ×
                        </span>
                      </button>
                    </motion.li>
                  ))}
                </AnimatePresence>
              </ul>
            )}
          </div>
        </div>

        {/* Rechte Spalte: QR + Start */}
        <div className="absolute bottom-16 right-4 top-12 flex w-[244px] flex-col justify-center gap-3 2xl:w-[300px]">
          <div
            data-world-block
            className="wk-poster-panel pointer-events-auto relative rounded-[var(--radius-card)] p-4 text-center"
          >
            <span
              aria-hidden="true"
              className="wk-tape absolute -top-2 right-6 h-4 w-20 rotate-2 rounded-[2px]"
            />
            <p className="text-[0.68rem] font-bold uppercase tracking-[0.22em] text-sky">
              Beitreten
            </p>
            <p className="mt-0.5 text-sm font-semibold leading-snug text-muted">
              Code eingeben oder QR-Code scannen
            </p>
            <div className="mx-auto mt-3 w-fit rounded-xl border-[3px] border-ink bg-ink p-2 shadow-[4px_4px_0_0_rgba(26,20,14,0.35)]">
              {qr ? (
                <img
                  src={qr}
                  alt={`QR-Code zum Beitreten: ${joinUrl}`}
                  className="h-44 w-44 2xl:h-56 2xl:w-56"
                />
              ) : (
                <div className="grid h-44 w-44 place-items-center text-xs font-semibold text-bg 2xl:h-56 2xl:w-56">
                  QR-Code wird erzeugt …
                </div>
              )}
            </div>
            <p className="mt-2 text-[0.68rem] font-bold uppercase tracking-[0.16em] text-muted">
              Mit dem Smartphone scannen
            </p>
            <p className="mt-2 text-base font-bold text-ink" aria-live="polite">
              <span className="text-accent">{connectedCount}</span> online ·{' '}
              <span className="text-accent">{participants.length}</span> beigetreten
            </p>
          </div>

          <div
            data-world-block
            className="wk-poster-panel pointer-events-auto rounded-[var(--radius-card)] p-4"
          >
            <Button
              size="lg"
              onClick={() => void advance()}
              disabled={acting || participants.length === 0}
              className="w-full py-4 text-lg 2xl:text-xl"
            >
              {acting ? 'Startet …' : 'Session starten'}
            </Button>
            <p
              className={cx(
                'mt-2 text-center text-xs leading-snug',
                participants.length === 0 ? 'font-semibold text-accent' : 'text-muted',
              )}
            >
              {participants.length === 0
                ? 'Mindestens eine Person muss beigetreten sein.'
                : `${participants.length} ${participants.length === 1 ? 'Person ist' : 'Personen sind'} bereit.`}
            </p>
          </div>
        </div>
      </div>
    );
    // Portal an <body>: #main ist in 3D ein Containing-Block für position: fixed
    // (will-change: transform) und würde die Panels auf der Seitenbreite festhalten.
    return createPortal(overlay, document.body);
  }

  return (
    <div className="mx-auto grid max-w-6xl gap-8 py-6 lg:grid-cols-[1fr_auto] lg:items-start">
      <div className="space-y-6">
        <div className="text-center lg:text-left">
          <p className="text-[0.68rem] font-bold uppercase tracking-[0.25em] text-accent">Beitreten</p>
          <p className="mt-1.5 text-xl text-muted">Code eingeben oder QR-Code scannen:</p>
          <div
            className="mt-3 select-all font-display text-[clamp(4rem,11vw,8.5rem)] font-normal uppercase leading-none tracking-[0.1em] text-ink"
            aria-label={`Session-Code: ${session.code.split('').join(' ')}`}
          >
            {session.code}
          </div>
          <p className="mt-3 break-all text-base text-muted">{joinUrl}</p>
        </div>

        <Card className="flex flex-wrap items-center gap-x-6 gap-y-2 text-base text-muted">
          <span>
            <strong className="text-ink">{opts.topics?.length ?? 'alle'}</strong> Themen
          </span>
          <span>Thesen: {opts.thesisSet === 'core' ? 'Kernthesen' : 'alle'}</span>
          <span>Wissensfragen: {opts.quiz ? 'an' : 'aus'}</span>
          <span>Zweitabstimmung: {opts.revote ? 'an' : 'aus'}</span>
          <span>Mindestgruppe: {opts.minGroupSize}</span>
          <span>
            Diskussion:{' '}
            {opts.discussion === false
              ? 'aus'
              : opts.discussionSeconds === 0
                ? 'ohne Timer'
                : `${Math.round(opts.discussionSeconds / 60)} Min.`}
          </span>
        </Card>
      </div>

      <div className="flex flex-col items-center gap-4">
        <div className="rounded-[var(--radius-card)] border-2 border-accent bg-ink p-4 shadow-[6px_6px_0_0_rgba(0,0,0,0.5)]">
          {qr ? (
            <img src={qr} alt={`QR-Code zum Beitreten: ${joinUrl}`} className="h-64 w-64 md:h-72 md:w-72" />
          ) : (
            <div className="grid h-64 w-64 place-items-center text-sm font-semibold text-bg md:h-72 md:w-72">
              QR-Code wird erzeugt …
            </div>
          )}
        </div>
        <p className="text-[0.68rem] font-bold uppercase tracking-[0.18em] text-muted">Mit dem Smartphone scannen</p>
      </div>

      <div className="lg:col-span-2">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-2xl font-semibold">
            Teilnehmende{' '}
            <span className="text-accent" aria-live="polite">
              {participants.length}
            </span>
            {connectedCount !== participants.length && (
              <span className="ml-2 text-base font-normal text-muted">({connectedCount} online)</span>
            )}
          </h2>
          <p className="text-sm text-muted">Chip anklicken, um jemanden zu entfernen (mit Rückfrage).</p>
        </div>

        {participants.length === 0 ? (
          <Card className="py-10 text-center text-xl text-muted">
            Noch niemand beigetreten. Der QR-Code und der Code oben warten auf die ersten Geräte.
          </Card>
        ) : (
          <ul className="flex flex-wrap gap-3" aria-label="Beigetretene Teilnehmende">
            <AnimatePresence initial={false}>
              {participants.map((p) => (
                <motion.li
                  key={p.id}
                  layout={!reduced}
                  initial={reduced ? false : { opacity: 0, scale: 0.7, y: 8 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={reduced ? undefined : { opacity: 0, scale: 0.7 }}
                  transition={{ type: 'spring', stiffness: 420, damping: 28 }}
                >
                  <button
                    type="button"
                    onClick={() => handleKick(p.id, p.nickname)}
                    title={`${p.nickname} entfernen`}
                    className={cx(
                      'inline-flex items-center gap-2 rounded-full px-5 py-3 text-lg font-semibold ring-1 transition hover:ring-kind-demand/70',
                      p.connected
                        ? 'bg-surface-2 text-ink ring-line'
                        : 'bg-surface text-muted ring-line/60 line-through',
                    )}
                  >
                    {!p.connected && (
                      <span aria-hidden="true" className="inline-block h-2.5 w-2.5 rounded-full bg-muted" />
                    )}
                    {p.nickname}
                    <span aria-hidden="true" className="text-sm text-muted">
                      ×
                    </span>
                  </button>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        )}

        <div className="mt-8 flex flex-wrap items-center gap-4">
          <Button
            size="lg"
            onClick={() => void advance()}
            disabled={acting || participants.length === 0}
            className="min-w-56 text-xl"
          >
            {acting ? 'Startet …' : 'Session starten'}
          </Button>
          {participants.length === 0 && (
            <p className="text-muted">Mindestens eine Person muss beigetreten sein.</p>
          )}
        </div>
      </div>
    </div>
  );
}
