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

  constructor(enabled = true) {
    this.enabledFlag = enabled;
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

  /** Kurzer, satter Retro-Treffer. */
  hit(strength = 1): void {
    const a = this.ready();
    if (!a) return;
    const vol = Math.min(1.2, strength);
    this.tone(a.ctx, a.master, 'square', 210, 58, 0.13, 0.3 * vol);
    this.tone(a.ctx, a.master, 'triangle', 130, 45, 0.16, 0.26 * vol);
    this.noiseBurst(a.ctx, a.master, 0.07, 0.2 * vol, 'highpass', 900);
  }

  /** Tritt: dumpferer, tieferer Treffer als ein Faustschlag. */
  kick(strength = 1): void {
    const a = this.ready();
    if (!a) return;
    const vol = Math.min(1.2, strength);
    this.tone(a.ctx, a.master, 'triangle', 150, 42, 0.2, 0.34 * vol);
    this.tone(a.ctx, a.master, 'square', 92, 38, 0.14, 0.2 * vol);
    this.noiseBurst(a.ctx, a.master, 0.1, 0.22 * vol, 'lowpass', 700);
  }

  /** Body-Slam: satter, tiefer Aufprall. */
  slam(): void {
    const a = this.ready();
    if (!a) return;
    this.tone(a.ctx, a.master, 'sine', 95, 28, 0.36, 0.44);
    this.tone(a.ctx, a.master, 'sawtooth', 62, 24, 0.24, 0.22);
    this.noiseBurst(a.ctx, a.master, 0.28, 0.3, 'lowpass', 480);
    this.noiseBurst(a.ctx, a.master, 0.09, 0.16, 'highpass', 1400, 0.02);
  }

  /** Kurzes Whoosh für Schwung/Spin. */
  whoosh(): void {
    const a = this.ready();
    if (!a) return;
    this.noiseBurst(a.ctx, a.master, 0.22, 0.11, 'bandpass', 1300);
    this.noiseBurst(a.ctx, a.master, 0.18, 0.07, 'bandpass', 2600, 0.05);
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
    const a = this.ready();
    if (!a) return;
    this.hit(1.2);
    this.tone(a.ctx, a.master, 'sawtooth', 330, 42, 0.48, 0.2, 0.05);
    this.noiseBurst(a.ctx, a.master, 0.32, 0.22, 'lowpass', 700, 0.04);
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
