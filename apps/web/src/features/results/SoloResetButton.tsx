import { useState } from 'react';
import { useSolo } from '../../lib/soloStore';
import { Button, cx } from '../../ui';

/**
 * Löscht alle lokal gespeicherten Solo-Daten (localStorage-Schlüssel `plenum-solo-v1`)
 * mit zweistufiger Bestätigung. Wird auf /ergebnis und /datenschutz verwendet.
 */
export function SoloResetButton({ className, label = 'Alle Daten löschen' }: { className?: string; label?: string }) {
  const reset = useSolo((s) => s.reset);
  const [armed, setArmed] = useState(false);
  const [done, setDone] = useState(false);

  return (
    <div className={cx('flex flex-wrap items-center gap-2', className)}>
      {!armed ? (
        <Button
          type="button"
          variant="secondary"
          onClick={() => {
            setArmed(true);
            setDone(false);
          }}
        >
          {label}
        </Button>
      ) : (
        <>
          <span className="text-sm text-muted">Wirklich alle lokal gespeicherten Antworten löschen?</span>
          <Button
            type="button"
            variant="primary"
            onClick={() => {
              reset();
              setArmed(false);
              setDone(true);
            }}
          >
            Ja, löschen
          </Button>
          <Button type="button" variant="ghost" onClick={() => setArmed(false)}>
            Abbrechen
          </Button>
        </>
      )}
      <span role="status" aria-live="polite" className={cx('text-sm', done ? 'text-ink' : 'sr-only')}>
        {done ? 'Alle lokal gespeicherten Daten wurden gelöscht.' : ''}
      </span>
    </div>
  );
}
