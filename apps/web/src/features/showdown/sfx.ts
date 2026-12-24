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
    if (!this.allow('hit', 75)) return;
    const a = this.ready();
    if (!a) return;
    const vol = Math.min(1.2, strength) * (0.85 + Math.random() * 0.25);
    const p = this.jitter(0.1);
    this.tone(a.ctx, a.master, 'square', 210 * p, 58 * p, 0.13, 0.28 * vol);
    this.tone(a.ctx, a.master, 'triangle', 130 * p, 45 * p, 0.16, 0.24 * vol);
    this.noiseBurst(a.ctx, a.master, 0.07, 0.18 * vol, 'highpass', 900 * p);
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
