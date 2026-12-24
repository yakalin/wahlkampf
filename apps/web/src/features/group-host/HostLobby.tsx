import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import * as QRCode from 'qrcode';
import type { PublicSessionState } from '@wk/protocol';
import { Button, Card, cx } from '../../ui';
import { useHostStore } from './hostStore';

export function HostLobby({ session }: { session: PublicSessionState }) {
  const reduced = useReducedMotion() ?? false;
  const advance = useHostStore((s) => s.advance);
  const kick = useHostStore((s) => s.kick);
  const acting = useHostStore((s) => s.acting);
  const [qr, setQr] = useState<string | null>(null);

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

  const participants = session.participants;
  const connectedCount = participants.filter((p) => p.connected).length;
  const opts = session.options;

  const handleKick = (id: string, nickname: string) => {
    if (window.confirm(`„${nickname}“ wirklich aus der Session entfernen?`)) {
      void kick(id);
    }
  };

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
          <span>Quiz: {opts.quiz ? 'an' : 'aus'}</span>
          <span>Zweitabstimmung: {opts.revote ? 'an' : 'aus'}</span>
          <span>Mindestgruppe: {opts.minGroupSize}</span>
          <span>
            Diskussion: {opts.discussionSeconds === 0 ? 'ohne Timer' : `${Math.round(opts.discussionSeconds / 60)} Min.`}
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
