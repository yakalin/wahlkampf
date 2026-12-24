/**
 * Liest den aktuellen Intro-Szenenindex aus dem DOM des Intro-Players, ohne dessen
 * Komponente zu ändern. Der IntroPlayer markiert den Fortschritt barrierefrei mit
 * `aria-current="step"` und `aria-label="Szene X von N: …"`; darauf setzen wir auf.
 * Falls eine überarbeitete Intro-Oberfläche diese Marker (noch) nicht hat, greift
 * ein zeitbasierter Fallback über die Szenendauern.
 */
import { useEffect, useRef, useState } from 'react';

function clampScene(index: number, count: number): number {
  return Math.max(0, Math.min(Math.max(0, count - 1), index));
}

function sceneFromLabel(el: HTMLElement, sceneCount: number): number | null {
  const dataIdx = el.dataset.sceneIndex;
  if (dataIdx !== undefined && Number.isFinite(Number(dataIdx))) {
    return clampScene(Number(dataIdx), sceneCount);
  }
  const label = el.getAttribute('aria-label') ?? '';
  const m = /Szene\s+(\d+)\s+von\s+(\d+)/i.exec(label);
  if (m && m[1]) return clampScene(Number(m[1]) - 1, sceneCount);
  return null;
}

function readActiveScene(sceneCount: number): number | null {
  if (typeof document === 'undefined' || sceneCount === 0) return null;
  const root =
    document.querySelector<HTMLElement>('[aria-label="Filmische Einführung"]') ??
    document.querySelector<HTMLElement>('[data-intro-player]');

  if (!root) {
    // Falls die Intro-Oberfläche umbenannt wurde: global nach dem Szenen-Marker suchen.
    const marker = Array.from(document.querySelectorAll<HTMLElement>('[aria-current="step"]')).find((el) =>
      /Szene\s+\d+\s+von\s+\d+/i.test(el.getAttribute('aria-label') ?? ''),
    );
    return marker ? sceneFromLabel(marker, sceneCount) : null;
  }

  const active = root.querySelector<HTMLElement>('[aria-current="step"]');
  if (active) {
    const fromActive = sceneFromLabel(active, sceneCount);
    if (fromActive !== null) return fromActive;
    const progressButtons = Array.from(root.querySelectorAll<HTMLButtonElement>('button')).filter((b) =>
      /Szene\s+\d+\s+von\s+\d+/i.test(b.getAttribute('aria-label') ?? ''),
    );
    const pos = progressButtons.indexOf(active as HTMLButtonElement);
    if (pos >= 0) return clampScene(pos, sceneCount);
  }

  const dataActive = root.querySelector<HTMLElement>('[data-active-scene]');
  if (dataActive) {
    const raw = dataActive.dataset.activeScene;
    if (raw !== undefined && Number.isFinite(Number(raw))) return clampScene(Number(raw), sceneCount);
  }

  const textMatch = /Szene\s+(\d+)\s+von\s+(\d+)/i.exec(root.textContent ?? '');
  if (textMatch && textMatch[1]) return clampScene(Number(textMatch[1]) - 1, sceneCount);
  return null;
}

export function useIntroSceneIndex(
  active: boolean,
  scenes: ReadonlyArray<{ duration?: number }>,
): number {
  const count = scenes.length;
  const [index, setIndex] = useState(0);
  const durationsRef = useRef<number[]>([]);
  durationsRef.current = scenes.map((s) => (typeof s.duration === 'number' ? s.duration : 6));

  useEffect(() => {
    if (!active || count === 0) return;
    setIndex(0);
    const startedAt = performance.now();
    let domSeen = false;

    const check = () => {
      const detected = readActiveScene(count);
      if (detected !== null) {
        domSeen = true;
        setIndex((prev) => (prev === detected ? prev : detected));
        return;
      }
      if (domSeen) return;
      // Fallback: Szene anhand der Szenendauern schätzen (nur wenn das DOM keinen Marker liefert).
      const elapsed = (performance.now() - startedAt) / 1000;
      const durations = durationsRef.current;
      let acc = 0;
      let estimated = count - 1;
      for (let i = 0; i < durations.length; i++) {
        acc += durations[i] ?? 6;
        if (elapsed < acc) {
          estimated = i;
          break;
        }
      }
      const next = clampScene(estimated, count);
      setIndex((prev) => (prev === next ? prev : next));
    };

    // Der Intro-Player meldet Szenenwechsel sofort per Event (kein 180-ms-Nachlauf
    // für Panel-Layout und Kamerafahrt); DOM-Beobachtung bleibt als Fallback.
    const onSceneEvent = (event: Event) => {
      const detail = (event as CustomEvent<{ index?: number }>).detail;
      if (typeof detail?.index === 'number' && Number.isFinite(detail.index)) {
        const next = clampScene(Math.round(detail.index), count);
        setIndex((prev) => (prev === next ? prev : next));
      }
    };

    window.addEventListener('wk-intro-scene-change', onSceneEvent);
    check();
    const id = window.setInterval(check, 180);
    return () => {
      window.removeEventListener('wk-intro-scene-change', onSceneEvent);
      window.clearInterval(id);
    };
  }, [active, count]);

  return index;
}
