import { useState, type CSSProperties } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import type { Topic } from '@wk/content-schema';
import { cx } from '../../ui';
import { topicGlyph } from './topicIcon';
import { TravelLink } from '../world3d/TravelLink';

export function TopicDoor({
  topic,
  index,
  completed,
  suggested,
}: {
  topic: Topic;
  index: number;
  completed: boolean;
  suggested: boolean;
}) {
  const reduce = useReducedMotion() ?? false;
  const [hovered, setHovered] = useState(false);
  const open = hovered && !reduce;

  const style = { '--topic': topic.color } as CSSProperties;
  const statusLabel = completed ? 'abgeschlossen' : suggested ? 'als Nächstes vorgeschlagen' : 'offen';

  return (
    <motion.div
      className="relative pt-2"
      style={style}
      initial={reduce ? false : { opacity: 0, y: 28 }}
      animate={{ opacity: 1, y: 0 }}
      transition={reduce ? { duration: 0 } : { duration: 0.5, delay: index * 0.07, ease: [0.22, 1, 0.36, 1] }}
      onHoverStart={() => setHovered(true)}
      onHoverEnd={() => setHovered(false)}
      onFocus={() => setHovered(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setHovered(false);
      }}
    >
      {suggested && !completed && (
        <span
          className="absolute left-5 top-0 z-20 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[0.7rem] font-bold uppercase tracking-wider text-[#0b1020] shadow-lg"
          style={{ background: 'var(--topic)' }}
        >
          <span aria-hidden="true">▶</span> Als Nächstes
        </span>
      )}

      <TravelLink
        to={`/raum/${topic.id}`}
        aria-label={`${topic.title} – ${statusLabel}`}
        className="group block rounded-[var(--radius-card)]"
      >
        <motion.div
          className={cx(
            'relative overflow-hidden rounded-[var(--radius-card)] p-[1.5px] transition-shadow',
            suggested && !completed ? 'ring-2 ring-[var(--topic)] ring-offset-2 ring-offset-bg' : '',
          )}
          style={{
            background: suggested
              ? 'var(--topic)'
              : 'linear-gradient(150deg, color-mix(in srgb, var(--topic) 42%, transparent), rgb(255 255 255 / 0.08))',
            boxShadow: completed
              ? '0 0 38px -10px var(--topic)'
              : suggested
                ? '0 0 42px -12px var(--topic)'
                : undefined,
          }}
          animate={reduce ? undefined : { y: hovered ? -6 : 0 }}
          transition={{ type: 'spring', stiffness: 260, damping: 22 }}
        >
          <div className="relative flex h-full flex-col rounded-[calc(var(--radius-card)-2px)] bg-bg-2/90 backdrop-blur-md">
            {/* Kopfzeile mit Status */}
            <div className="flex items-center justify-between gap-2 px-4 pt-3.5 text-xs">
              <span className="font-mono uppercase tracking-[0.18em] text-muted">
                Raum {String(index + 1).padStart(2, '0')}
              </span>
              {completed ? (
                <span
                  className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-semibold text-[#0b1020]"
                  style={{ background: 'var(--topic)' }}
                >
                  <span aria-hidden="true">✓</span> Abgeschlossen
                </span>
              ) : (
                <span className="rounded-full px-2.5 py-0.5 font-semibold text-muted ring-1 ring-line">Offen</span>
              )}
            </div>

            {/* Tür mit Tiefe */}
            <div className="px-4 pb-1 pt-3">
              <div className="relative h-44 overflow-hidden rounded-2xl [perspective:900px] sm:h-48">
                {/* Licht hinter der Tür */}
                <div
                  aria-hidden="true"
                  className="absolute inset-0 flex flex-col items-center justify-center gap-1 rounded-2xl"
                  style={{
                    background:
                      'radial-gradient(ellipse 85% 80% at 62% 50%, color-mix(in srgb, var(--topic) 72%, white 8%), color-mix(in srgb, var(--topic) 22%, transparent) 55%, transparent 85%)',
                  }}
                >
                  <span className="text-3xl font-semibold text-[#0b1020]/80" aria-hidden="true">
                    →
                  </span>
                  <span className="text-xs font-bold uppercase tracking-widest text-[#0b1020]/70">Eintreten</span>
                </div>

                {/* Türflügel */}
                <motion.div
                  aria-hidden="true"
                  className="absolute inset-0 flex flex-col items-center justify-center gap-2 overflow-hidden rounded-2xl border border-white/10"
                  style={{
                    transformOrigin: 'left center',
                    transformStyle: 'preserve-3d',
                    background:
                      'linear-gradient(155deg, color-mix(in srgb, var(--topic) 34%, #111a33) 0%, color-mix(in srgb, var(--topic) 10%, #0b1020) 60%, #0b1020 100%)',
                  }}
                  animate={reduce ? undefined : { rotateY: open ? -46 : 0 }}
                  transition={{ type: 'spring', stiffness: 190, damping: 21 }}
                >
                  {/* Glas-/Paneel-Linien */}
                  <div
                    className="pointer-events-none absolute inset-0 opacity-40"
                    style={{
                      backgroundImage:
                        'linear-gradient(90deg, transparent 49.5%, rgb(255 255 255 / 0.16) 50%, transparent 50.5%), linear-gradient(0deg, transparent 63%, rgb(255 255 255 / 0.12) 64%, transparent 65%)',
                    }}
                  />
                  <div
                    className="absolute inset-0 opacity-25"
                    style={{
                      background:
                        'linear-gradient(120deg, transparent 20%, rgb(255 255 255 / 0.22) 42%, transparent 58%)',
                    }}
                  />
                  <span className="relative text-6xl drop-shadow-[0_8px_18px_rgba(0,0,0,0.4)]">{topicGlyph(topic.icon)}</span>
                  <span className="relative inline-flex items-center gap-1.5 rounded-full bg-black/25 px-3 py-1 text-[0.68rem] font-semibold uppercase tracking-[0.16em] text-white/80 backdrop-blur-sm">
                    <span
                      className="h-1.5 w-1.5 rounded-full"
                      style={{ background: 'var(--topic)', boxShadow: '0 0 10px var(--topic)' }}
                    />
                    Themenraum
                  </span>
                  {/* Türgriff */}
                  <span className="absolute right-2.5 top-1/2 h-9 w-1.5 -translate-y-1/2 rounded-full bg-white/30" />
                </motion.div>

                {/* Abschluss-Glow */}
                {completed && (
                  <motion.div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 rounded-2xl"
                    style={{
                      boxShadow: 'inset 0 0 30px -6px var(--topic)',
                      background: 'linear-gradient(180deg, transparent 55%, color-mix(in srgb, var(--topic) 18%, transparent))',
                    }}
                    animate={reduce ? undefined : { opacity: [0.55, 1, 0.55] }}
                    transition={{ duration: 3.2, repeat: Infinity, ease: 'easeInOut' }}
                  />
                )}
              </div>
            </div>

            {/* Titel & Untertitel */}
            <div className="flex flex-1 items-end justify-between gap-3 px-4 pb-4 pt-3">
              <div className="min-w-0">
                <h3 className="font-display text-xl font-semibold leading-tight text-ink transition-colors group-hover:text-[var(--topic)] sm:text-[1.35rem]">
                  {topic.title}
                </h3>
                <p className="mt-1 line-clamp-2 text-sm text-muted">{topic.subtitle}</p>
              </div>
              <span
                aria-hidden="true"
                className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-base font-bold text-[#0b1020] transition-transform group-hover:translate-x-0.5"
                style={{ background: 'var(--topic)' }}
              >
                →
              </span>
            </div>
          </div>
        </motion.div>
      </TravelLink>
    </motion.div>
  );
}
