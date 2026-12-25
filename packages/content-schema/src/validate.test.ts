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

describe('Einfache Sprache', () => {
  it('wendet vereinfachte Texte an und lässt IDs/Quellen unverändert', async () => {
    const { applyEasyLanguage, hasEasyLanguage } = await import('./easy.ts');
    const b = makeBundle();
    expect(hasEasyLanguage(b)).toBe(false);
    expect(applyEasyLanguage(b)).toBe(b);
    b.easy = [
      {
        topic: 'klima',
        title: 'Klima',
        scenes: [{ scene: 0, title: 'Klima und Strom' }],
        theses: [{ id: 'klima-01', statement: 'Ab 2035 sollen keine neuen Benzin-Autos mehr verkauft werden.' }],
        quiz: [],
      },
    ];
    expect(validateBundle(b)).toEqual([]);
    expect(hasEasyLanguage(b)).toBe(true);
    const easy = applyEasyLanguage(b);
    expect(easy.topics[0]!.title).toBe('Klima');
    expect(easy.topics[0]!.intro.scenes[0]).toMatchObject({ type: 'title', title: 'Klima und Strom' });
    expect(easy.theses[0]!.statement).toContain('Benzin-Autos');
    expect(easy.theses[0]!.id).toBe('klima-01');
    expect(easy.theses[0]!.sources).toEqual(['src-1']);
    expect(easy.theses[0]!.pro).toEqual(['Klimaschutz']); // ohne Fassung → Original
    expect(easy.positions).toBe(b.positions);
    expect(b.theses[0]!.statement).toContain('Verbrenner'); // Original unverändert
  });

  it('erkennt unbekannte Szenen, falsche Felder und fremde Thesen', () => {
    const b = makeBundle();
    b.easy = [
      {
        topic: 'klima',
        scenes: [
          { scene: 3, text: 'Gibt es nicht' },
          { scene: 0, label: 'Nur bei Zahlen-Szenen' },
        ],
        theses: [{ id: 'gibt-es-nicht', statement: 'Eine These, die es nicht gibt.' }],
        quiz: [{ id: 'quiz-x', question: 'Frage?' }],
      },
    ];
    const errors = validateBundle(b);
    expect(errors.some((e) => e.includes('Szene 3 existiert nicht'))).toBe(true);
    expect(errors.some((e) => e.includes('erlaubt kein Feld "label"'))).toBe(true);
    expect(errors.some((e) => e.includes('unbekannte These "gibt-es-nicht"'))).toBe(true);
    expect(errors.some((e) => e.includes('unbekannte Wissensfrage "quiz-x"'))).toBe(true);
  });

  it('Diskussionsimpulse: Leitfragen/Rollen werden vereinfacht, Argument-Quellen bleiben erhalten', async () => {
    const { applyEasyLanguage } = await import('./easy.ts');
    const b = makeBundle();
    b.theses[0]!.pro = [{ text: 'Der Verkehr verfehlt seine Ziele.', source: 'src-1', kind: 'fact' }];
    b.theses[0]!.discussion = {
      questions: ['Was wäre ein fairer Weg?'],
      perspectives: [
        { role: 'Pendlerin', prompt: 'Was heißt das für dich?' },
        { role: 'Zulieferer', prompt: 'Was heißt das für Jobs?' },
      ],
    };
    b.easy = [
      {
        topic: 'klima',
        scenes: [],
        theses: [
          {
            id: 'klima-01',
            statement: 'Ab 2035 sollen keine neuen Benzin-Autos mehr verkauft werden.',
            pro: ['Der Verkehr schafft seine Ziele nicht.'],
            discussion: { questions: ['Was ist ein fairer Weg?'] },
          },
        ],
        quiz: [],
      },
    ];
    expect(validateBundle(b)).toEqual([]);
    const easy = applyEasyLanguage(b);
    expect(easy.theses[0]!.pro[0]).toEqual({ text: 'Der Verkehr schafft seine Ziele nicht.', source: 'src-1', kind: 'fact' });
    expect(easy.theses[0]!.discussion?.questions).toEqual(['Was ist ein fairer Weg?']);
    expect(easy.theses[0]!.discussion?.perspectives?.[0]?.role).toBe('Pendlerin');
  });

  it('Diskussion: Fakten-Argumente brauchen Quellen, Anzahl in Einfacher Sprache muss passen', () => {
    const b = makeBundle();
    b.theses[0]!.contra = [{ text: 'Zahl ohne Beleg', kind: 'fact' }, { text: 'x', source: 'gibt-es-nicht' }];
    b.theses[0]!.discussion = { questions: ['Frage eins?', 'Frage zwei?'] };
    b.easy = [
      {
        topic: 'klima',
        scenes: [],
        theses: [{ id: 'klima-01', statement: 'Eine einfache These hier.', discussion: { questions: ['Nur eine?'] } }],
        quiz: [],
      },
    ];
    const errors = validateBundle(b);
    expect(errors.some((e) => e.includes('contra[0]: Fakten brauchen eine Quelle'))).toBe(true);
    expect(errors.some((e) => e.includes('unbekannte Quelle "gibt-es-nicht"'))).toBe(true);
    expect(errors.some((e) => e.includes('braucht 2 Leitfragen'))).toBe(true);
  });
});
