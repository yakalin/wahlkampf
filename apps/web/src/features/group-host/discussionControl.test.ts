import { describe, expect, it } from 'vitest';
import type { HostAggregate } from '@wk/protocol';
import type { Distribution } from '@wk/matching';
import {
  buildDiscussionPlan,
  discussionDistribution,
  discussionFirstSide,
  discussionMethodLabel,
  revealedArguments,
} from './discussionControl';

const dist: Distribution = {
  counts: { '2': 2, '1': 0, '0': 1, '-1': 0, '-2': 1 },
  skipped: 0,
  total: 4,
  mean: 0.5,
  spread: null,
};

describe('Diskussionsplan (gestufte Diskussion)', () => {
  it('wählt die erste Seite stabil aus Session-Code + These und wechselt über Thesen', () => {
    expect(discussionFirstSide('ABC234', 'migration-01')).toBe(
      discussionFirstSide('abc234', 'migration-01'),
    );
    const sides = new Set<string>();
    for (let i = 1; i <= 20; i++) {
      sides.add(discussionFirstSide('ABC234', `these-${i}`));
    }
    expect(sides).toEqual(new Set(['pro', 'contra']));
  });

  it('offen: Leitfrage → Argumentpaare → Rollenkarten (nur wenn vorhanden)', () => {
    const plan = buildDiscussionPlan({
      method: 'open',
      sessionCode: 'ABC234',
      thesisId: 'migration-01',
      hasPerspectives: true,
      proCount: 3,
      contraCount: 3,
    });
    expect(plan.steps.map((s) => s.kind)).toEqual([
      'question',
      'arguments',
      'arguments',
      'arguments',
      'perspectives',
    ]);
    expect(plan.argumentStepCount).toBe(3);

    const withoutRoles = buildDiscussionPlan({
      method: 'open',
      sessionCode: 'ABC234',
      thesisId: 'migration-01',
      hasPerspectives: false,
      proCount: 2,
      contraCount: 2,
    });
    expect(withoutRoles.steps.map((s) => s.kind)).toEqual(['question', 'arguments', 'arguments']);
  });

  it('Positionslinie: Linie → Argumente → ggf. Rollen (keine Leitfrage davor)', () => {
    const plan = buildDiscussionPlan({
      method: 'line',
      sessionCode: 'ABC234',
      thesisId: 'migration-01',
      hasPerspectives: true,
      proCount: 2,
      contraCount: 2,
    });
    expect(plan.steps.map((s) => s.kind)).toEqual(['line', 'arguments', 'arguments', 'perspectives']);
  });

  it('Perspektivwechsel: Rollen → Leitfrage → Argumente; ohne Rollen wie offen', () => {
    const plan = buildDiscussionPlan({
      method: 'perspectives',
      sessionCode: 'ABC234',
      thesisId: 'migration-01',
      hasPerspectives: true,
      proCount: 2,
      contraCount: 2,
    });
    expect(plan.steps.map((s) => s.kind)).toEqual([
      'perspectives',
      'question',
      'arguments',
      'arguments',
    ]);

    const fallback = buildDiscussionPlan({
      method: 'perspectives',
      sessionCode: 'ABC234',
      thesisId: 'migration-01',
      hasPerspectives: false,
      proCount: 2,
      contraCount: 2,
    });
    expect(fallback.steps.map((s) => s.kind)).toEqual(['question', 'arguments', 'arguments']);
  });

  it('zeigt nie eine Seite zuerst komplett: je Paar ein Pro und ein Contra, zuerst die Seed-Seite', () => {
    const plan = buildDiscussionPlan({
      method: 'open',
      sessionCode: 'ABC234',
      thesisId: 'migration-01',
      hasPerspectives: false,
      proCount: 3,
      contraCount: 3,
    });
    const firstArgStep = plan.steps[1];
    expect(firstArgStep?.kind).toBe('arguments');
    if (firstArgStep?.kind === 'arguments') {
      expect(firstArgStep.reveal).toHaveLength(2);
      expect(firstArgStep.reveal[0]?.side).toBe(plan.firstSide);
      expect(firstArgStep.reveal.map((r) => r.side).sort()).toEqual(['contra', 'pro']);
    }
    for (let i = 0; i < plan.argumentStepCount; i++) {
      const visible = revealedArguments(plan, i + 1);
      expect(visible.pro).toHaveLength(i + 1);
      expect(visible.contra).toHaveLength(i + 1);
    }
  });

  it('hängt übrige Argumente bei ungleicher Anzahl als letzten Schritt an', () => {
    const plan = buildDiscussionPlan({
      method: 'open',
      sessionCode: 'ABC234',
      thesisId: 'migration-01',
      hasPerspectives: false,
      proCount: 4,
      contraCount: 2,
    });
    expect(plan.argumentStepCount).toBe(3);
    const before = revealedArguments(plan, 2);
    expect(before).toEqual({ pro: [0, 1], contra: [0, 1] });
    const lastStep = plan.steps[3];
    expect(lastStep?.kind).toBe('arguments');
    if (lastStep?.kind === 'arguments') {
      expect(lastStep.reveal).toEqual([
        { side: 'pro', index: 2 },
        { side: 'pro', index: 3 },
      ]);
    }
    expect(revealedArguments(plan, 3)).toEqual({ pro: [0, 1, 2, 3], contra: [0, 1] });

    const other = buildDiscussionPlan({
      method: 'line',
      sessionCode: 'ABC234',
      thesisId: 'migration-01',
      hasPerspectives: false,
      proCount: 1,
      contraCount: 3,
    });
    expect(revealedArguments(other, 1)).toEqual({ pro: [0], contra: [0] });
    expect(revealedArguments(other, 2)).toEqual({ pro: [0], contra: [0, 1, 2] });
  });

  it('zeigt vor dem Argumenteschritt noch keine Argumente und bei „Alles zeigen“ alle', () => {
    const plan = buildDiscussionPlan({
      method: 'line',
      sessionCode: 'ABC234',
      thesisId: 'migration-01',
      hasPerspectives: true,
      proCount: 3,
      contraCount: 2,
    });
    expect(revealedArguments(plan, 0)).toEqual({ pro: [], contra: [] });
    expect(revealedArguments(plan, 0, true)).toEqual({
      pro: [0, 1, 2],
      contra: [0, 1],
    });
  });

  it('liefert Methodennamen für Lobby/Anzeige', () => {
    expect(discussionMethodLabel('open')).toBe('Offen');
    expect(discussionMethodLabel('line')).toBe('Positionslinie');
    expect(discussionMethodLabel('perspectives')).toBe('Rollen');
    expect(discussionMethodLabel(undefined)).toBe('Offen');
  });
});

describe('Verteilungs-Erinnerung (k-Anonymität)', () => {
  const aggregate: HostAggregate = {
    distributions: {
      'these-a:1': { suppressed: false, data: dist },
      'these-b:1': { suppressed: true, n: 2 },
      'these-c:1': { suppressed: false, data: dist },
      'these-c:2': { suppressed: false, data: { ...dist, total: 5 } },
      'these-d:1': { suppressed: false, data: dist },
      'these-d:2': { suppressed: true, n: 2 },
    },
    shifts: {},
    quiz: {},
    groupMatches: null,
  };

  it('nutzt die Verteilung der gerade gezeigten Runde (Revote bevorzugt Runde 2)', () => {
    expect(discussionDistribution(aggregate, 'these-a')?.total).toBe(4);
    expect(discussionDistribution(aggregate, 'these-c')?.total).toBe(5);
  });

  it('zeigt keinen Balken bei suppressed oder fehlenden Daten', () => {
    expect(discussionDistribution(aggregate, 'these-b')).toBeNull();
    expect(discussionDistribution(aggregate, 'these-d')).toBeNull();
    expect(discussionDistribution(aggregate, 'fehlt')).toBeNull();
    expect(discussionDistribution(null, 'these-a')).toBeNull();
  });
});
