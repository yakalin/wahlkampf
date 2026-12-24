import { describe, expect, it } from 'vitest';
import { ContentBundleSchema, type ContentBundle } from './index.ts';
import { validateBundle } from './validate.ts';

/** Gültiges Minimal-Bundle, das alle redaktionellen Regeln erfüllt. */
function makeBundle(): ContentBundle {
  return ContentBundleSchema.parse({
    pack: {
      id: 'btw2025',
      title: 'Bundestagswahl 2025',
      election: 'Bundestagswahl 2025',
      updated: '2025-01-21',
      party_selection_criterion: 'Im Bundestag vertretene Parteien (Testkriterium)',
      parties: ['cdu-csu', 'spd'],
      topics: ['klima'],
      disclaimer: 'Keine Wahlempfehlung.',
      review_status: 'draft',
    },
    parties: [
      { id: 'cdu-csu', name: 'CDU/CSU', short: 'CDU/CSU', color: '#000000' },
      { id: 'spd', name: 'SPD', short: 'SPD', color: '#e3000f' },
    ],
    fighters: [
      {
        id: 'merz',
        party: 'cdu-csu',
        display_name: 'Friedrich Merz',
        mode: 'person',
        catchphrases: [{ text: 'Ran an die Schuldenbremse!' }],
      },
      {
        id: 'klingbeil',
        party: 'spd',
        display_name: 'Lars Klingbeil',
        mode: 'person',
        catchphrases: [{ text: 'Zusammenhalt stärken!' }],
      },
    ],
    topics: [
      {
        id: 'klima',
        title: 'Klima und Energie',
        subtitle: 'Energiepolitik',
        color: '#2f8f6b',
        icon: 'leaf',
        intro: {
          scenes: [{ type: 'title', title: 'Klima und Energie' }],
        },
        theses: ['klima-01'],
        quiz: [],
      },
    ],
    theses: [
      {
        id: 'klima-01',
        topic: 'klima',
        statement: 'Das Verbrenner-Aus für Neuwagen ab 2035 soll bestehen bleiben.',
        core: true,
        explainer: 'Die EU hat beschlossen …',
        pro: ['Klimaschutz'],
        contra: ['Technologieoffenheit'],
        sources: ['src-1'],
      },
    ],
    quiz: [],
    positions: [
      {
        thesis: 'klima-01',
        program: [
          {
            party: 'cdu-csu',
            position: 'disagree',
            justification: 'Test',
            source: 'src-1',
            last_updated: '2025-01-21',
          },
          {
            party: 'spd',
            position: 'agree',
            justification: 'Test',
            source: 'src-1',
            last_updated: '2025-01-21',
          },
        ],
        votes: [],
      },
    ],
    votes: [],
    sources: [
      {
        id: 'src-1',
        title: 'Wahlprogramm',
        publisher: 'CDU',
        url: 'https://example.org/programm',
        published: '2025-01-20',
        accessed: '2025-01-21',
      },
    ],
    built_at: '2025-01-21T00:00:00.000Z',
  });
}

describe('validateBundle', () => {
  it('akzeptiert ein gültiges Minimal-Bundle ohne Fehler', () => {
    expect(validateBundle(makeBundle())).toEqual([]);
  });

  it('erkennt fehlende Positionen für eine These', () => {
    const b = makeBundle();
    b.positions = [];
    const errors = validateBundle(b);
    expect(errors.some((e) => e.includes('klima-01') && e.includes('keine Positionen hinterlegt'))).toBe(
      true,
    );
  });

  it('erkennt fehlende Programmposition für eine Pack-Partei', () => {
    const b = makeBundle();
    const pos = b.positions[0]!;
    pos.program = pos.program.filter((p) => p.party === 'cdu-csu');
    const errors = validateBundle(b);
    expect(
      errors.some((e) => e.includes('klima-01') && e.includes('Programmposition für "spd" fehlt')),
    ).toBe(true);
  });

  it('erkennt unbekannte Quellen in Positionen, Thesen und Kämpfer-Sprüchen', () => {
    const pos = makeBundle();
    pos.positions[0]!.program[0]!.source = 'gibt-es-nicht';
    expect(validateBundle(pos).some((e) => e.includes('unbekannte Quelle "gibt-es-nicht"'))).toBe(
      true,
    );

    const thesis = makeBundle();
    thesis.theses[0]!.sources = ['fehlende-quelle'];
    expect(validateBundle(thesis).some((e) => e.includes('unbekannte Quelle "fehlende-quelle"'))).toBe(
      true,
    );

    const fighter = makeBundle();
    fighter.fighters[0]!.catchphrases[0]!.source = 'auch-unbekannt';
    expect(validateBundle(fighter).some((e) => e.includes('unbekannte Quelle "auch-unbekannt"'))).toBe(
      true,
    );
  });

  it('erkennt unbekannte Quelle in einer Intro-Szene', () => {
    const b = makeBundle();
    b.topics[0]!.intro.scenes.push({
      type: 'text',
      kind: 'demand',
      text: 'Eine Forderung.',
      duration: 6,
      source: 'nicht-vorhanden',
    });
    expect(validateBundle(b).some((e) => e.includes('unbekannte Quelle "nicht-vorhanden"'))).toBe(true);
  });

  it('erkennt fehlende Quelle bei einer Fakten-Szene', () => {
    const b = makeBundle();
    b.topics[0]!.intro.scenes.push({
      type: 'text',
      kind: 'fact',
      text: '≈ 55 % Anteil erneuerbarer Energien.',
      duration: 6,
    });
    expect(validateBundle(b).some((e) => e.includes('Fakten brauchen eine Quelle'))).toBe(true);
  });

  it('erkennt Quiz-correct außerhalb der Optionen', () => {
    const b = makeBundle();
    b.quiz.push({
      type: 'choice',
      id: 'klima-q1',
      topic: 'klima',
      question: 'Welche Option?',
      explanation: 'Weil …',
      source: 'src-1',
      time_limit: 20,
      options: ['A', 'B'],
      correct: 2,
    });
    b.topics[0]!.quiz.push('klima-q1');
    const errors = validateBundle(b);
    expect(
      errors.some(
        (e) => e.includes('Quiz klima-q1') && e.includes('"correct" zeigt auf nicht existierende Option'),
      ),
    ).toBe(true);
  });

  it('akzeptiert Hotspots mit gültigem Szenenverweis', () => {
    const b = makeBundle();
    b.topics[0]!.hotspots = [{ prop: 'wind', label: 'Windrad', scene: 0 }];
    expect(validateBundle(b)).toEqual([]);
  });

  it('erkennt Hotspot mit Szenenverweis außerhalb der Intro-Szenen', () => {
    const b = makeBundle();
    b.topics[0]!.hotspots = [{ prop: 'wind', label: 'Windrad', scene: 3 }];
    expect(
      validateBundle(b).some(
        (e) => e.includes('Hotspot "wind"') && e.includes('außerhalb der 1 Intro-Szenen'),
      ),
    ).toBe(true);
  });

  it('erkennt doppelte Hotspot-Requisiten', () => {
    const b = makeBundle();
    b.topics[0]!.hotspots = [
      { prop: 'wind', label: 'Windrad', scene: 0 },
      { prop: 'wind', label: 'Zweites Windrad', scene: 0 },
    ];
    expect(validateBundle(b).some((e) => e.includes('doppelter Hotspot "wind"'))).toBe(true);
  });

  it('erkennt ungleiche Anzahl Kämpfer-Sprüche', () => {
    const b = makeBundle();
    b.fighters[0]!.catchphrases.push({ text: 'Noch ein zweiter Spruch!' });
    const errors = validateBundle(b);
    expect(errors.some((e) => e.startsWith('Gleichbehandlung:') && e.includes('unterschiedlich viele Sprüche'))).toBe(
      true,
    );
  });
});
