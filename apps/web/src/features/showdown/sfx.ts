/**
 * Prozedural erzeugte Retro-Arcade-Sounds per WebAudio – keine externen
 * Sounddateien, kein Nachbau bekannter Spiel-Sounds. Optional wird der
 * Kommentator über die Browser-Sprachausgabe (de-DE) vorgelesen.
 *
 * Alle Audio-Aufrufe sind defensiv gekapselt: ein geschlossener/blockierter
 * AudioContext darf den Showdown niemals unterbrechen.
 */

type AudioCtxCtor = new () => AudioContext;

export class ShowdownSfx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private enabledFlag: boolean;
  /** Letzter Abspielzeitpunkt je Sound-Typ (Drosselung bei hoher Trefferfrequenz). */
  private lastPlayed = new Map<string, number>();

  constructor(enabled = true) {
    this.enabledFlag = enabled;
  }

  private allow(key: string, minGapMs: number): boolean {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const last = this.lastPlayed.get(key) ?? -1e9;
    if (now - last < minGapMs) return false;
    this.lastPlayed.set(key, now);
    return true;
  }

  private jitter(amount = 0.08): number {
    return 1 + (Math.random() * 2 - 1) * amount;
  }

  get enabled(): boolean {
    return this.enabledFlag;
  }

  setEnabled(enabled: boolean): void {
    this.enabledFlag = enabled;
    this.guard(() => {
      if (this.master && this.ctx) {
        try {
          this.master.gain.setTargetAtTime(enabled ? 0.6 : 0, this.ctx.currentTime, 0.02);
        } catch {
          this.master.gain.value = enabled ? 0.6 : 0;
        }
      }
    });
    if (!enabled) this.stopSpeech();
  }

  /** Muss aus einer Nutzer-Geste (Start-Button) aufgerufen werden (Autoplay-Policy). */
  unlock(): void {
    if (typeof window === 'undefined') return;
    this.guard(() => {
      if (this.ctx && this.ctx.state === 'closed') this.dropContext();
      if (!this.ctx) {
        const w = window as unknown as {
          AudioContext?: AudioCtxCtor;
          webkitAudioContext?: AudioCtxCtor;
        };
        const Ctor = w.AudioContext ?? w.webkitAudioContext;
        if (!Ctor) return;
        this.ctx = new Ctor();
        const gain = this.ctx.createGain();
        gain.gain.value = this.enabledFlag ? 0.6 : 0;
        gain.connect(this.ctx.destination);
        this.master = gain;
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => undefined);
    });
  }

  private dropContext(): void {
    this.ctx = null;
    this.master = null;
  }

  private guard(fn: () => void): void {
    try {
      fn();
    } catch {
      // Audio ist optional – Kontext verwerfen und beim nächsten Mal neu aufbauen.
      this.dropContext();
    }
  }

  private ready(): { ctx: AudioContext; master: GainNode } | null {
    if (!this.enabledFlag) return null;
    if (this.ctx && this.ctx.state === 'closed') this.dropContext();
    if (!this.ctx || !this.master) return null;
    if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => undefined);
    return { ctx: this.ctx, master: this.master };
  }

  private noiseBurst(
    ctx: AudioContext,
    master: GainNode,
    duration: number,
    volume: number,
    filterType: BiquadFilterType,
    filterFreq: number,
    delay = 0,
  ): void {
    this.guard(() => {
      const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * duration));
      const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < sampleCount; i++) data[i] = Math.random() * 2 - 1;
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = filterType;
      filter.frequency.value = filterFreq;
      const g = ctx.createGain();
      const t = ctx.currentTime + delay;
      g.gain.setValueAtTime(volume, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + duration);
      src.connect(filter);
      filter.connect(g);
      g.connect(master);
      src.start(t);
      src.stop(t + duration + 0.02);
    });
  }

  private tone(
    ctx: AudioContext,
    master: GainNode,
    type: OscillatorType,
    freqStart: number,
    freqEnd: number,
    duration: number,
    volume: number,
    delay = 0,
  ): void {
    this.guard(() => {
      const t = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.setValueAtTime(freqStart, t);
      if (freqEnd !== freqStart) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t + duration);
      }
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(volume, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
      osc.connect(g);
      g.connect(master);
      osc.start(t);
      osc.stop(t + duration + 0.03);
    });
  }

  /** Kurzer, satter Retro-Treffer (gedrosselt, leicht variiert in Tonhöhe/Lautstärke). */
  hit(strength = 1): void {
    if (!this.allow('hit', 70)) return;
    const a = this.ready();
    if (!a) return;
    const vol = Math.min(1.2, strength) * (0.85 + Math.random() * 0.25);
    const p = this.jitter(0.1);
    // Tiefer Punch-Korpus + kurzer transientscharfer Knall + Slap-Noise
    this.tone(a.ctx, a.master, 'sine', 190 * p, 52 * p, 0.11, 0.36 * vol);
    this.tone(a.ctx, a.master, 'square', 250 * p, 72 * p, 0.075, 0.2 * vol);
    this.noiseBurst(a.ctx, a.master, 0.045, 0.26 * vol, 'highpass', 1400 * p);
    this.noiseBurst(a.ctx, a.master, 0.11, 0.16 * vol, 'bandpass', 780 * p);
  }

  /** Schwerer Treffer (Big Hit/Konter): mehr Wumms, längerer Nachhall. */
  heavyHit(strength = 1): void {
    if (!this.allow('heavy', 110)) return;
    const a = this.ready();
    if (!a) return;
    const vol = Math.min(1.3, strength) * (0.9 + Math.random() * 0.2);
    const p = this.jitter(0.08);
    this.tone(a.ctx, a.master, 'sine', 150 * p, 34 * p, 0.24, 0.5 * vol);
    this.tone(a.ctx, a.master, 'triangle', 220 * p, 48 * p, 0.14, 0.3 * vol);
    this.tone(a.ctx, a.master, 'square', 120 * p, 44 * p, 0.1, 0.16 * vol);
    this.noiseBurst(a.ctx, a.master, 0.06, 0.34 * vol, 'highpass', 1900 * p);
    this.noiseBurst(a.ctx, a.master, 0.2, 0.2 * vol, 'lowpass', 620 * p);
    this.noiseBurst(a.ctx, a.master, 0.35, 0.1 * vol, 'bandpass', 420 * p, 0.03);
  }

  /** Gleichzeitiger Schlagabtausch: metallisches Doppel-Klack + kurzer Wumms. */
  clash(): void {
    if (!this.allow('clash', 90)) return;
    const a = this.ready();
    if (!a) return;
    const p = this.jitter(0.08);
    this.tone(a.ctx, a.master, 'triangle', 520 * p, 300 * p, 0.09, 0.22);
    this.tone(a.ctx, a.master, 'square', 740 * p, 420 * p, 0.06, 0.12);
    this.tone(a.ctx, a.master, 'sine', 140 * p, 50 * p, 0.14, 0.24);
    this.noiseBurst(a.ctx, a.master, 0.05, 0.22, 'bandpass', 2400 * p);
    this.noiseBurst(a.ctx, a.master, 0.16, 0.12, 'lowpass', 700 * p);
  }

  /** Block: dumpfer, kurzer Aufprall auf Deckung. */
  block(strength = 1): void {
    if (!this.allow('block', 70)) return;
    const a = this.ready();
    if (!a) return;
    const vol = Math.min(1.15, strength) * (0.85 + Math.random() * 0.2);
    const p = this.jitter(0.07);
    this.tone(a.ctx, a.master, 'sine', 160 * p, 70 * p, 0.1, 0.24 * vol);
    this.noiseBurst(a.ctx, a.master, 0.06, 0.16 * vol, 'lowpass', 850 * p);
  }

  /** Tritt: dumpferer, tieferer Treffer als ein Faustschlag. */
  kick(strength = 1): void {
    if (!this.allow('kick', 90)) return;
    const a = this.ready();
    if (!a) return;
    const vol = Math.min(1.2, strength) * (0.85 + Math.random() * 0.25);
    const p = this.jitter(0.09);
    this.tone(a.ctx, a.master, 'triangle', 150 * p, 42 * p, 0.2, 0.3 * vol);
    this.tone(a.ctx, a.master, 'square', 92 * p, 38 * p, 0.14, 0.18 * vol);
    this.noiseBurst(a.ctx, a.master, 0.1, 0.2 * vol, 'lowpass', 700 * p);
  }

  /** Body-Slam: satter, tiefer Aufprall. */
  slam(): void {
    if (!this.allow('slam', 130)) return;
    const a = this.ready();
    if (!a) return;
    const p = this.jitter(0.06);
    this.tone(a.ctx, a.master, 'sine', 95 * p, 28 * p, 0.36, 0.42);
    this.tone(a.ctx, a.master, 'sawtooth', 62 * p, 24 * p, 0.24, 0.2);
    this.noiseBurst(a.ctx, a.master, 0.28, 0.28, 'lowpass', 480 * p);
    this.noiseBurst(a.ctx, a.master, 0.09, 0.14, 'highpass', 1400 * p, 0.02);
  }

  /** Kurzes Whoosh für Schwung/Spin/Ausweichen. */
  whoosh(): void {
    if (!this.allow('whoosh', 110)) return;
    const a = this.ready();
    if (!a) return;
    const p = this.jitter(0.15);
    this.noiseBurst(a.ctx, a.master, 0.22, 0.09, 'bandpass', 1300 * p);
    this.noiseBurst(a.ctx, a.master, 0.18, 0.06, 'bandpass', 2600 * p, 0.05);
  }

  /** Seil-Abpraller: federndes „Boing“ mit kurzem Wumms. */
  rope(): void {
    if (!this.allow('rope', 140)) return;
    const a = this.ready();
    if (!a) return;
    const p = this.jitter(0.1);
    this.tone(a.ctx, a.master, 'triangle', 210 * p, 340 * p, 0.16, 0.24);
    this.tone(a.ctx, a.master, 'sine', 420 * p, 250 * p, 0.22, 0.16, 0.04);
    this.noiseBurst(a.ctx, a.master, 0.09, 0.14, 'bandpass', 720 * p);
    this.noiseBurst(a.ctx, a.master, 0.14, 0.08, 'highpass', 1800 * p, 0.03);
  }

  /** Wahlzettel-Rascheln (mehrere kurze, helle Papierbursts). */
  rustle(duration = 0.9): void {
    const a = this.ready();
    if (!a) return;
    const bursts = Math.max(3, Math.round(duration * 9));
    for (let i = 0; i < bursts; i++) {
      const delay = (i / bursts) * duration;
      this.noiseBurst(
        a.ctx,
        a.master,
        0.07 + Math.random() * 0.06,
        0.05 + Math.random() * 0.05,
        'highpass',
        2400 + Math.random() * 1800,
        delay,
      );
    }
  }

  /** Präsidiums-Glocke (zwei Schläge). */
  bell(): void {
    const a = this.ready();
    if (!a) return;
    this.guard(() => {
      for (const delay of [0, 0.2]) {
        for (const [freq, vol] of [
          [880, 0.18],
          [1320, 0.11],
          [1760, 0.07],
          [2640, 0.04],
        ] as const) {
          const t = a.ctx.currentTime + delay;
          const osc = a.ctx.createOscillator();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, t);
          const g = a.ctx.createGain();
          g.gain.setValueAtTime(vol, t);
          g.gain.exponentialRampToValueAtTime(0.0001, t + 0.85);
          osc.connect(g);
          g.connect(a.master);
          osc.start(t);
          osc.stop(t + 0.9);
        }
      }
    });
  }

  /** K.O.-Sound: satter Treffer + absteigender Ton. */
  ko(): void {
    if (!this.allow('ko', 180)) return;
    const a = this.ready();
    if (!a) return;
    this.hit(1.2);
    this.tone(a.ctx, a.master, 'sawtooth', 330, 42, 0.48, 0.2, 0.05);
    this.noiseBurst(a.ctx, a.master, 0.32, 0.22, 'lowpass', 700, 0.04);
  }

  /* ---------------- Sieger-Animationen ---------------- */

  private sustainedTone(
    ctx: AudioContext,
    master: GainNode,
    type: OscillatorType,
    freq: number,
    duration: number,
    volume: number,
    opts: { attack?: number; release?: number; vibratoHz?: number; vibratoCents?: number } = {},
  ): void {
    this.guard(() => {
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      const g = ctx.createGain();
      const attack = opts.attack ?? 0.12;
      const release = opts.release ?? 0.3;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(0.001, volume), t + attack);
      g.gain.setValueAtTime(Math.max(0.001, volume), t + Math.max(attack, duration - release));
      g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
      osc.connect(g);
      g.connect(master);
      if (opts.vibratoHz && opts.vibratoCents) {
        const lfo = ctx.createOscillator();
        lfo.type = 'sine';
        lfo.frequency.value = opts.vibratoHz;
        const lfoGain = ctx.createGain();
        lfoGain.gain.value = opts.vibratoCents;
        lfo.connect(lfoGain);
        lfoGain.connect(osc.detune);
        lfo.start(t);
        lfo.stop(t + duration + 0.05);
      }
      osc.start(t);
      osc.stop(t + duration + 0.05);
    });
  }

  /** Langes, brummendes Alphorn (zwei gehaltene Töne mit leichter Vibration). */
  alphorn(): void {
    if (!this.allow('alphorn', 400)) return;
    const a = this.ready();
    if (!a) return;
    this.sustainedTone(a.ctx, a.master, 'sawtooth', 98, 2.1, 0.16, {
      attack: 0.18,
      release: 0.45,
      vibratoHz: 4.6,
      vibratoCents: 9,
    });
    this.sustainedTone(a.ctx, a.master, 'triangle', 196, 2.1, 0.11, {
      attack: 0.22,
      release: 0.45,
      vibratoHz: 4.6,
      vibratoCents: 7,
    });
    this.sustainedTone(a.ctx, a.master, 'sine', 294, 2.1, 0.05, {
      attack: 0.3,
      release: 0.5,
      vibratoHz: 4.6,
      vibratoCents: 5,
    });
    this.noiseBurst(a.ctx, a.master, 1.7, 0.025, 'bandpass', 420, 0.15);
  }

  /** Kuhglocke: helle, metallische Partialtöne mit kurzem Nachhall. */
  cowbell(): void {
    if (!this.allow('cowbell', 80)) return;
    const a = this.ready();
    if (!a) return;
    const p = this.jitter(0.06);
    this.guard(() => {
      const t = a.ctx.currentTime;
      for (const [freq, vol, dur] of [
        [587, 0.12, 0.28],
        [845, 0.09, 0.24],
        [1123, 0.06, 0.2],
        [1580, 0.04, 0.16],
      ] as const) {
        const osc = a.ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq * p, t);
        const g = a.ctx.createGain();
        g.gain.setValueAtTime(vol, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        osc.connect(g);
        g.connect(a.master);
        osc.start(t);
        osc.stop(t + dur + 0.03);
      }
      this.noiseBurst(a.ctx, a.master, 0.08, 0.05, 'highpass', 3200, 0.005);
    });
  }

  /** Doppel-Wumms: tiefer Bumms plus helles Feuerwerks-Knistern. */
  wumms(): void {
    if (!this.allow('wumms', 350)) return;
    const a = this.ready();
    if (!a) return;
    this.tone(a.ctx, a.master, 'sine', 110, 32, 0.65, 0.46);
    this.tone(a.ctx, a.master, 'sawtooth', 72, 28, 0.42, 0.2);
    this.noiseBurst(a.ctx, a.master, 0.45, 0.3, 'lowpass', 620);
    for (let i = 0; i < 5; i++) {
      this.noiseBurst(a.ctx, a.master, 0.12, 0.06, 'highpass', 2800 + i * 500, 0.12 + i * 0.07);
    }
  }

  /** Motorbrummen eines kleinen Propellerflugzeugs im Vorbeiflug. */
  planeFlyby(): void {
    if (!this.allow('plane', 500)) return;
    const a = this.ready();
    if (!a) return;
    const p = this.jitter(0.08);
    this.tone(a.ctx, a.master, 'sawtooth', 150 * p, 108 * p, 0.6, 0.07);
    this.tone(a.ctx, a.master, 'square', 75 * p, 55 * p, 0.6, 0.05);
    this.noiseBurst(a.ctx, a.master, 0.55, 0.045, 'bandpass', 700 * p, 0.02);
  }

  /** Handy-Auslöser für das Selfie-Video. */
  shutter(): void {
    if (!this.allow('shutter', 120)) return;
    const a = this.ready();
    if (!a) return;
    this.noiseBurst(a.ctx, a.master, 0.035, 0.14, 'highpass', 3600);
    this.noiseBurst(a.ctx, a.master, 0.05, 0.1, 'bandpass', 1800, 0.06);
  }

  /** Düsenjet: tiefes Dröhnen plus rauschendes Triebwerk (Deportationsflug). */
  jet(): void {
    if (!this.allow('jet', 600)) return;
    const a = this.ready();
    if (!a) return;
    const p = this.jitter(0.06);
    this.sustainedTone(a.ctx, a.master, 'sawtooth', 64 * p, 1.35, 0.2, {
      attack: 0.18,
      release: 0.42,
      vibratoHz: 11,
      vibratoCents: 18,
    });
    this.sustainedTone(a.ctx, a.master, 'square', 31 * p, 1.35, 0.12, { attack: 0.24, release: 0.4 });
    this.noiseBurst(a.ctx, a.master, 1.25, 0.15, 'lowpass', 620 * p, 0.05);
    this.noiseBurst(a.ctx, a.master, 0.5, 0.07, 'bandpass', 1400 * p, 0.02);
  }

  /** Hydraulik-Zischen + Klacken einer sich öffnenden Flugzeugtür. */
  door(): void {
    if (!this.allow('door', 250)) return;
    const a = this.ready();
    if (!a) return;
    this.noiseBurst(a.ctx, a.master, 0.26, 0.09, 'bandpass', 2300);
    this.tone(a.ctx, a.master, 'sine', 140, 76, 0.16, 0.2, 0.05);
    this.tone(a.ctx, a.master, 'square', 72, 52, 0.1, 0.08, 0.08);
  }

  /** Weiches „Puff“ für Windstoß/Einsteigen. */
  poof(): void {
    if (!this.allow('poof', 110)) return;
    const a = this.ready();
    if (!a) return;
    const p = this.jitter(0.12);
    this.noiseBurst(a.ctx, a.master, 0.2, 0.1, 'lowpass', 900 * p);
    this.tone(a.ctx, a.master, 'sine', 170 * p, 66, 0.13, 0.12);
  }

  /** Geldregen: Papierrascheln und feine Schein-/Münz-Klimperer. */
  cash(): void {
    if (!this.allow('cash', 300)) return;
    const a = this.ready();
    if (!a) return;
    this.rustle(1.1);
    for (let i = 0; i < 4; i++) {
      const f = 1550 + Math.random() * 900;
      this.tone(a.ctx, a.master, 'sine', f, f * 1.02, 0.09, 0.035, 0.12 + i * 0.19);
    }
  }

  /** Schwerer Plumps (Aktenkoffer/Tresor). */
  thud(): void {
    if (!this.allow('thud', 220)) return;
    const a = this.ready();
    if (!a) return;
    const p = this.jitter(0.07);
    this.tone(a.ctx, a.master, 'sine', 112 * p, 36 * p, 0.3, 0.4);
    this.tone(a.ctx, a.master, 'triangle', 78 * p, 30 * p, 0.22, 0.2);
    this.noiseBurst(a.ctx, a.master, 0.2, 0.2, 'lowpass', 520 * p);
    this.noiseBurst(a.ctx, a.master, 0.08, 0.08, 'highpass', 1800 * p, 0.03);
  }

  /** Stempeluhr: kurzer mechanischer „Ka-chunk“. */
  stamp(): void {
    if (!this.allow('stamp', 150)) return;
    const a = this.ready();
    if (!a) return;
    this.tone(a.ctx, a.master, 'square', 190, 88, 0.07, 0.11);
    this.noiseBurst(a.ctx, a.master, 0.06, 0.13, 'bandpass', 1500);
    this.tone(a.ctx, a.master, 'sine', 320, 140, 0.09, 0.07, 0.04);
  }

  /** Gedächtnisnebel: luftiges Rauschen mit tiefem, weichem Sog. */
  fog(): void {
    if (!this.allow('fog', 600)) return;
    const a = this.ready();
    if (!a) return;
    this.sustainedTone(a.ctx, a.master, 'triangle', 74, 1.6, 0.07, { attack: 0.35, release: 0.6 });
    this.noiseBurst(a.ctx, a.master, 1.5, 0.06, 'bandpass', 480, 0.05);
    this.noiseBurst(a.ctx, a.master, 0.9, 0.04, 'bandpass', 900, 0.45);
  }

  /** Notizzettel-Rascheln (kurz, hell). */
  paper(): void {
    if (!this.allow('paper', 110)) return;
    const a = this.ready();
    if (!a) return;
    for (let i = 0; i < 3; i++) {
      this.noiseBurst(a.ctx, a.master, 0.06 + Math.random() * 0.04, 0.07, 'highpass', 2800 + Math.random() * 1400, i * 0.05);
    }
  }

  /** Trockener, kleiner „Wumms“ (ohne Feuerwerk). */
  dryPop(): void {
    if (!this.allow('drypop', 220)) return;
    const a = this.ready();
    if (!a) return;
    const p = this.jitter(0.07);
    this.tone(a.ctx, a.master, 'square', 230 * p, 62 * p, 0.12, 0.22);
    this.tone(a.ctx, a.master, 'sine', 120 * p, 46 * p, 0.17, 0.2);
    this.noiseBurst(a.ctx, a.master, 0.09, 0.12, 'lowpass', 700 * p);
  }

  /** Wärmepumpen-Lüfter: weiches Summen. */
  fan(): void {
    if (!this.allow('fan', 500)) return;
    const a = this.ready();
    if (!a) return;
    this.sustainedTone(a.ctx, a.master, 'triangle', 182, 0.8, 0.06, {
      attack: 0.12,
      release: 0.3,
      vibratoHz: 17,
      vibratoCents: 6,
    });
    this.noiseBurst(a.ctx, a.master, 0.75, 0.04, 'bandpass', 950);
  }

  /** Metall-Plumps einer Wärmepumpe. */
  clank(): void {
    if (!this.allow('clank', 130)) return;
    const a = this.ready();
    if (!a) return;
    const p = this.jitter(0.09);
    this.tone(a.ctx, a.master, 'triangle', 230 * p, 76 * p, 0.2, 0.24);
    this.tone(a.ctx, a.master, 'square', 165 * p, 70 * p, 0.12, 0.12);
    this.noiseBurst(a.ctx, a.master, 0.14, 0.14, 'lowpass', 900 * p);
    this.noiseBurst(a.ctx, a.master, 0.06, 0.08, 'highpass', 2400 * p, 0.015);
  }

  /** Riesiger Topfdeckel kracht aufs Modell-Hochhaus. */
  lidSlam(): void {
    if (!this.allow('lidslam', 700)) return;
    const a = this.ready();
    if (!a) return;
    const p = this.jitter(0.04);
    this.tone(a.ctx, a.master, 'sine', 136 * p, 30 * p, 0.7, 0.5);
    this.tone(a.ctx, a.master, 'sawtooth', 72 * p, 26 * p, 0.42, 0.22);
    this.noiseBurst(a.ctx, a.master, 0.48, 0.3, 'lowpass', 560 * p);
    this.noiseBurst(a.ctx, a.master, 0.16, 0.12, 'highpass', 2200 * p, 0.02);
    this.guard(() => {
      const t = a.ctx.currentTime;
      for (const [freq, vol, dur] of [
        [430, 0.1, 0.55],
        [645, 0.07, 0.42],
        [910, 0.05, 0.3],
      ] as const) {
        const osc = a.ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq * p, t);
        const g = a.ctx.createGain();
        g.gain.setValueAtTime(vol, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        osc.connect(g);
        g.connect(a.master);
        osc.start(t);
        osc.stop(t + dur + 0.03);
      }
    });
  }

  /** TikTok-artiges Herz-Blupp. */
  heart(): void {
    if (!this.allow('heart', 140)) return;
    const a = this.ready();
    if (!a) return;
    const p = this.jitter(0.12);
    this.tone(a.ctx, a.master, 'sine', 620 * p, 990 * p, 0.11, 0.08);
    this.tone(a.ctx, a.master, 'triangle', 930 * p, 1320 * p, 0.09, 0.045, 0.05);
  }

  /** Jubel-/Erfolgs-Arpeggio. */
  cheer(): void {
    const a = this.ready();
    if (!a) return;
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((freq, i) => {
      this.tone(a.ctx, a.master, 'triangle', freq, freq, 0.22, 0.14, i * 0.085);
      this.tone(a.ctx, a.master, 'square', freq / 2, freq / 2, 0.16, 0.05, i * 0.085);
    });
    this.noiseBurst(a.ctx, a.master, 0.75, 0.09, 'bandpass', 1500, 0.1);
  }

  /** Möwenschrei (Piraten-Scholz): zwei helle, leicht abflachende Rufe. */
  gull(): void {
    if (!this.allow('gull', 500)) return;
    const a = this.ready();
    if (!a) return;
    const p = this.jitter(0.08);
    this.guard(() => {
      for (const [delay, base] of [
        [0, 1180],
        [0.24, 1060],
      ] as const) {
        const t = a.ctx.currentTime + delay;
        const osc = a.ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(base * p, t);
        osc.frequency.exponentialRampToValueAtTime(base * 0.62 * p, t + 0.2);
        const lfo = a.ctx.createOscillator();
        lfo.type = 'sine';
        lfo.frequency.value = 34;
        const lfoGain = a.ctx.createGain();
        lfoGain.gain.value = 55;
        lfo.connect(lfoGain);
        lfoGain.connect(osc.frequency);
        const g = a.ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.075, t + 0.025);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
        osc.connect(g);
        g.connect(a.master);
        osc.start(t);
        osc.stop(t + 0.24);
        lfo.start(t);
        lfo.stop(t + 0.24);
      }
    });
  }

  /** Schiffsglocke: tiefer, metallischer Glockenton mit langem Nachhall. */
  shipBell(): void {
    if (!this.allow('shipbell', 350)) return;
    const a = this.ready();
    if (!a) return;
    const p = this.jitter(0.04);
    this.guard(() => {
      for (const delay of [0, 0.14]) {
        for (const [freq, vol, dur] of [
          [392, 0.16, 1.1],
          [588, 0.1, 0.85],
          [784, 0.065, 0.65],
          [1176, 0.04, 0.45],
        ] as const) {
          const t = a.ctx.currentTime + delay;
          const osc = a.ctx.createOscillator();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq * p, t);
          const g = a.ctx.createGain();
          g.gain.setValueAtTime(vol * (delay > 0 ? 0.6 : 1), t);
          g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
          osc.connect(g);
          g.connect(a.master);
          osc.start(t);
          osc.stop(t + dur + 0.03);
        }
      }
      this.noiseBurst(a.ctx, a.master, 0.08, 0.04, 'highpass', 2600, 0.005);
    });
  }

  /** Kurzer Tick beim Rundenwechsel. */
  tick(): void {
    const a = this.ready();
    if (!a) return;
    this.tone(a.ctx, a.master, 'square', 620, 620, 0.07, 0.1);
  }

  /** Kommentator-Text auf Deutsch vorlesen (optional, nur wenn Ton an). */
  speak(text: string): void {
    if (!this.enabledFlag || typeof window === 'undefined') return;
    if (!('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') return;
    try {
      const synth = window.speechSynthesis;
      synth.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'de-DE';
      u.rate = 1.15;
      u.pitch = 1;
      u.volume = 0.9;
      synth.speak(u);
    } catch {
      // Sprachausgabe ist optional.
    }
  }

  stopSpeech(): void {
    if (typeof window === 'undefined') return;
    try {
      if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    } catch {
      // egal
    }
  }

  dispose(): void {
    this.stopSpeech();
    const ctx = this.ctx;
    this.dropContext();
    if (ctx) {
      try {
        if (ctx.state !== 'closed') void ctx.close().catch(() => undefined);
      } catch {
        // egal
      }
    }
  }
}
