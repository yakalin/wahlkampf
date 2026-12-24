/**
 * Meldet, welche Bildränder ein HTML-Panel (plus Entwurfs-Banner oben und Host-Leiste unten)
 * belegt, damit die 3D-Welt ihr Bild in den freien Bereich rückt (`FrameInsetSync`).
 */
import { useEffect, type RefObject } from 'react';
import { useWorld } from './store';

export function useFrameInset(
  panelRef: RefObject<HTMLElement | null>,
  side: 'left' | 'right',
  active = true,
) {
  const setFrameInset = useWorld((s) => s.setFrameInset);

  useEffect(() => {
    if (!active) return;
    let raf = 0;
    const measure = () => {
      const W = window.innerWidth;
      const H = window.innerHeight;
      if (W <= 0 || H <= 0) return;
      const panel = panelRef.current?.getBoundingClientRect();
      const banner = document.querySelector<HTMLElement>('#root > [role="note"]');
      const bar = document.querySelector<HTMLElement>('.wk-host-bar');
      const top = banner ? Math.max(0, banner.getBoundingClientRect().bottom) / H : 0;
      const bottom = bar ? Math.max(0, H - bar.getBoundingClientRect().top) / H : 0;
      const gap = 16;
      // Schmale Bildschirme: Panel liegt unten/über dem Bild – dann nur oben/unten berücksichtigen
      const beside = panel && panel.width > 0 && panel.width < W * 0.6;
      const left = beside && side === 'left' ? (panel.right + gap) / W : 0;
      const right = beside && side === 'right' ? (W - panel.left + gap) / W : 0;
      setFrameInset({ left, right, top, bottom });
    };
    const schedule = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(measure);
    };
    measure();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(schedule) : null;
    if (panelRef.current) ro?.observe(panelRef.current);
    window.addEventListener('resize', schedule);
    // Panel kann nach einer Kamerafahrt erst später eingeblendet/vermessen werden
    const timer = window.setInterval(measure, 1000);
    return () => {
      cancelAnimationFrame(raf);
      ro?.disconnect();
      window.removeEventListener('resize', schedule);
      window.clearInterval(timer);
      setFrameInset(null);
    };
  }, [panelRef, side, active, setFrameInset]);
}
