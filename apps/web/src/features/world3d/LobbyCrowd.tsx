/**
 * Runde 10: Teilnehmende der Gruppen-Lobby als Figuren auf dem Vorplatz (mit Namen über dem Kopf).
 *
 * Liest `useWorld().crowd` (nur in der Lobby gefüllt; Datenschutz: Nicknames nie ab
 * Session-Start in der Welt). Weist jedem Teilnehmenden einen festen Platz in der
 * Bildschirm-Komposition zu, erzeugt deterministisch aus der ID das Aussehen und
 * animiert Aufploppen / Idle / Entfernen. Hinzukommende Personen erscheinen sofort,
 * entfernte (gekickte/getrennte) verschwinden mit kurzer Animation; getrennte Personen
 * bleiben ausgegraut/halbtransparent sitzen.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'motion/react';
import { useThree } from '@react-three/fiber';
import { useWorld, type WorldQuality } from './store';
import { appearanceForId } from './lobby/appearance';
import { CROWD_CAPACITY, SLOTS, SLOT_ORDER, layoutLabels } from './lobby/layout';
import { REMOVE_DURATION, nowSeconds } from './lobby/anim';
import { CrowdFigures } from './lobby/CrowdFigures';
import { CrowdLabels } from './lobby/CrowdLabels';
import { CrowdPops } from './lobby/CrowdPops';
import type { LabelEntry, MemberRuntime } from './lobby/types';

export function LobbyCrowd({ quality }: { quality: WorldQuality }) {
  const crowd = useWorld((s) => s.crowd);
  const reducedMotion = useReducedMotion() ?? false;
  const invalidate = useThree((s) => s.invalidate);

  const membersRef = useRef(new Map<string, MemberRuntime>());
  const slotOwnerRef = useRef<Array<string | null>>(new Array(CROWD_CAPACITY).fill(null));
  const timersRef = useRef(new Map<string, number>());
  const mountedRef = useRef(true);
  const [entries, setEntries] = useState<LabelEntry[]>([]);

  const recomputeLabels = useCallback(() => {
    const reqs: Array<{ id: string; name: string; connected: boolean; slot: number }> = [];
    for (const m of membersRef.current.values()) {
      reqs.push({ id: m.id, name: m.name, connected: m.connected, slot: m.slot });
    }
    setEntries(layoutLabels(reqs));
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      for (const t of timersRef.current.values()) window.clearTimeout(t);
      timersRef.current.clear();
    };
  }, []);

  useEffect(() => {
    const now = nowSeconds();
    const members = membersRef.current;
    const slotOwner = slotOwnerRef.current;
    const timers = timersRef.current;
    const incoming = new Set(crowd.map((c) => c.id));
    let changed = false;

    // Entfernte Personen: kurze Ausblend-Animation, danach Platz freigeben.
    for (const m of members.values()) {
      if (!incoming.has(m.id) && m.removeAt == null) {
        m.removeAt = now;
        changed = true;
        if (!timers.has(m.id)) {
          const timer = window.setTimeout(
            () => {
              timers.delete(m.id);
              const cur = members.get(m.id);
              if (cur && cur.removeAt != null) {
                members.delete(m.id);
                if (slotOwner[cur.slot] === m.id) slotOwner[cur.slot] = null;
                if (mountedRef.current) recomputeLabels();
                invalidate();
              }
            },
            Math.ceil(REMOVE_DURATION * 1000) + 80,
          );
          timers.set(m.id, timer);
        }
      }
    }

    // Neue / aktualisierte Teilnehmende
    for (const c of crowd) {
      const existing = members.get(c.id);
      if (!existing) {
        let slot = -1;
        for (const cand of SLOT_ORDER) {
          if (!slotOwner[cand]) {
            slot = cand;
            break;
          }
        }
        if (slot < 0) continue;
        const spec = SLOTS[slot];
        if (!spec) continue;
        const member: MemberRuntime = {
          id: c.id,
          name: c.name,
          connected: c.connected,
          slot,
          appearance: appearanceForId(c.id),
          worldHeight: spec.worldHeight,
          spawnAt: now,
          removeAt: null,
        };
        members.set(c.id, member);
        slotOwner[slot] = c.id;
        changed = true;
      } else {
        if (existing.removeAt != null) {
          const t = timers.get(c.id);
          if (t) {
            window.clearTimeout(t);
            timers.delete(c.id);
          }
          existing.removeAt = null;
          existing.spawnAt = now;
          changed = true;
        }
        if (existing.name !== c.name || existing.connected !== c.connected) {
          existing.name = c.name;
          existing.connected = c.connected;
          changed = true;
        }
      }
    }

    if (changed) {
      recomputeLabels();
      invalidate();
    }
  }, [crowd, invalidate, recomputeLabels]);

  return (
    <group>
      <CrowdFigures membersRef={membersRef} quality={quality} reducedMotion={reducedMotion} />
      <CrowdLabels entries={entries} membersRef={membersRef} reducedMotion={reducedMotion} />
      <CrowdPops membersRef={membersRef} reducedMotion={reducedMotion} />
    </group>
  );
}
