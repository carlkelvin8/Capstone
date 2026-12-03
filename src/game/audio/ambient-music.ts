"use client";

const STORAGE_KEY = "questlearn:music-muted";

export type MusicMood = "overworld" | "adventure" | "sanctuary";

type MusicListener = (state: {
  muted: boolean;
  playing: boolean;
  mood: MusicMood;
}) => void;

type AudioContextConstructor = typeof AudioContext;

function resolveAudioContextClass(): AudioContextConstructor | null {
  if (typeof window === "undefined") return null;
  const win = window as Window & {
    webkitAudioContext?: AudioContextConstructor;
  };
  return window.AudioContext ?? win.webkitAudioContext ?? null;
}

interface ChordVoicing {
  bass: number;
  pad: number[];
  arp: number[];
}

// D Lydian / Astral Overworld: dreamy, expansive open-world MMORPG feel
const OVERWORLD_PROGRESSION: ChordVoicing[] = [
  {
    bass: 73.42, // D2
    pad: [146.83, 220.0, 277.18, 329.63], // D3, A3, C#4, E4 (Dmaj9)
    arp: [587.33, 659.25, 739.99, 880.0, 1108.73], // D5, E5, F#5, A5, C#6
  },
  {
    bass: 82.41, // E2
    pad: [164.81, 246.94, 293.66, 369.99], // E3, B3, D4, F#4 (Em9)
    arp: [659.25, 739.99, 880.0, 987.77, 1174.66], // E5, F#5, A5, B5, D6
  },
  {
    bass: 61.74, // B1
    pad: [123.47, 185.0, 220.0, 293.66], // B2, F#3, A3, D4 (Bm7)
    arp: [587.33, 739.99, 880.0, 987.77, 1174.66], // D5, F#5, A5, B5, D6
  },
  {
    bass: 55.0, // A1
    pad: [138.59, 196.0, 246.94, 329.63], // C#3, G3, B3, E4 (A13sus)
    arp: [554.37, 659.25, 739.99, 880.0, 1108.73], // C#5, E5, F#5, A5, C#6
  },
];

// A Dorian / Adventure: mystical & heroic for Play & Sky Run
const ADVENTURE_PROGRESSION: ChordVoicing[] = [
  {
    bass: 55.0, // A1
    pad: [110.0, 164.81, 196.0, 246.94], // A2, E3, G3, B3 (Am9)
    arp: [440.0, 523.25, 659.25, 783.99, 987.77], // A4, C5, E5, G5, B5
  },
  {
    bass: 65.41, // C2
    pad: [130.81, 196.0, 246.94, 293.66], // C3, G3, B3, D4 (Cmaj9)
    arp: [523.25, 659.25, 783.99, 987.77, 1174.66], // C5, E5, G5, B5, D6
  },
  {
    bass: 73.42, // D2
    pad: [146.83, 220.0, 261.63, 329.63], // D3, A3, C4, E4 (Dm9 / D7sus)
    arp: [587.33, 659.25, 739.99, 880.0, 1046.5], // D5, E5, F#5, A5, C6
  },
  {
    bass: 61.74, // B1
    pad: [123.47, 196.0, 246.94, 329.63], // B2, G3, B3, E4 (Em7/B)
    arp: [493.88, 659.25, 783.99, 987.77, 1174.66], // B4, E5, G5, B5, D6
  },
];

// F Lydian / Sanctuary: serene & warm for Teacher / Admin / Progress
const SANCTUARY_PROGRESSION: ChordVoicing[] = [
  {
    bass: 87.31, // F2
    pad: [174.61, 220.0, 261.63, 329.63], // F3, A3, C4, E4 (Fmaj7)
    arp: [523.25, 659.25, 698.46, 880.0, 1046.5], // C5, E5, F5, A5, C6
  },
  {
    bass: 98.0, // G2
    pad: [196.0, 246.94, 293.66, 349.23], // G3, B3, D4, F4 (G6/7)
    arp: [587.33, 659.25, 783.99, 987.77, 1174.66], // D5, E5, G5, B5, D6
  },
  {
    bass: 82.41, // E2
    pad: [164.81, 246.94, 293.66, 392.0], // E3, B3, D4, G4 (Em7)
    arp: [493.88, 659.25, 783.99, 987.77, 1174.66], // B4, E5, G5, B5, D6
  },
  {
    bass: 55.0, // A1
    pad: [130.81, 196.0, 246.94, 329.63], // C3, G3, B3, E4 (Am9)
    arp: [440.0, 523.25, 659.25, 783.99, 987.77], // A4, C5, E5, G5, B5
  },
];

/**
 * Zero-dependency Web Audio MMORPG / open-world ambient synthesizer.
 * Creates lush detuned pads, stereo-delayed celestial harp arpeggios,
 * and a warm sub-bass drone that adapts to the current QuestLearn realm.
 */
export class QuestAmbientMusic {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private wetBus: GainNode | null = null;
  private dryBus: GainNode | null = null;

  private muted = false;
  private hydrated = false;
  private playing = false;
  private mood: MusicMood = "overworld";

  private chordTimer: number | null = null;
  private arpTimer: number | null = null;
  private chordIndex = 0;
  private arpStep = 0;

  private readonly listeners = new Set<MusicListener>();

  private ensureHydrated(): void {
    if (this.hydrated || typeof window === "undefined") return;
    this.hydrated = true;
    try {
      this.muted = window.localStorage.getItem(STORAGE_KEY) === "1";
    } catch {
      this.muted = false;
    }
  }

  public getState(): { muted: boolean; playing: boolean; mood: MusicMood } {
    this.ensureHydrated();
    return { muted: this.muted, playing: this.playing, mood: this.mood };
  }

  public isMuted(): boolean {
    this.ensureHydrated();
    return this.muted;
  }

  public subscribe(listener: MusicListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(): void {
    const snapshot = this.getState();
    for (const fn of [...this.listeners]) {
      fn(snapshot);
    }
  }

  public setMood(next: MusicMood): void {
    if (this.mood === next) return;
    this.mood = next;
    this.emit();
  }

  public setMuted(next: boolean): void {
    this.ensureHydrated();
    this.muted = next;
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(STORAGE_KEY, next ? "1" : "0");
      } catch {
        // Ignore storage errors in private mode
      }
    }
    if (next) {
      this.stop();
    } else {
      this.start();
    }
    this.emit();
  }

  public toggleMuted(): boolean {
    const next = !this.isMuted();
    this.setMuted(next);
    return next;
  }

  private ensureAudioGraph(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const Ctor = resolveAudioContextClass();
      if (!Ctor) return null;
      this.ctx = new Ctor();
    }

    if (!this.masterGain || !this.dryBus || !this.wetBus) {
      const ctx = this.ctx;
      const master = ctx.createGain();
      master.gain.setValueAtTime(0.0001, ctx.currentTime);

      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-14, ctx.currentTime);
      compressor.ratio.setValueAtTime(4, ctx.currentTime);
      master.connect(compressor);
      compressor.connect(ctx.destination);

      const dry = ctx.createGain();
      dry.gain.setValueAtTime(0.75, ctx.currentTime);
      dry.connect(master);

      // Cross-coupled cosmic delay network for open-world reverb feel
      const wet = ctx.createGain();
      wet.gain.setValueAtTime(0.45, ctx.currentTime);

      const delayL = ctx.createDelay(1.0);
      delayL.delayTime.setValueAtTime(0.37, ctx.currentTime);
      const delayR = ctx.createDelay(1.0);
      delayR.delayTime.setValueAtTime(0.53, ctx.currentTime);

      const dampL = ctx.createBiquadFilter();
      dampL.type = "lowpass";
      dampL.frequency.setValueAtTime(1750, ctx.currentTime);
      const dampR = ctx.createBiquadFilter();
      dampR.type = "lowpass";
      dampR.frequency.setValueAtTime(1550, ctx.currentTime);

      const fbL = ctx.createGain();
      fbL.gain.setValueAtTime(0.38, ctx.currentTime);
      const fbR = ctx.createGain();
      fbR.gain.setValueAtTime(0.36, ctx.currentTime);

      wet.connect(delayL);
      wet.connect(delayR);

      delayL.connect(dampL);
      dampL.connect(fbL);
      fbL.connect(delayR);
      dampL.connect(master);

      delayR.connect(dampR);
      dampR.connect(fbR);
      fbR.connect(delayL);
      dampR.connect(master);

      this.masterGain = master;
      this.dryBus = dry;
      this.wetBus = wet;
    }

    return this.ctx;
  }

  public start(): boolean {
    this.ensureHydrated();
    if (this.muted || typeof window === "undefined") return false;

    const ctx = this.ensureAudioGraph();
    if (!ctx || !this.masterGain) return false;

    if (ctx.state === "suspended") {
      void ctx.resume().catch(() => {
        // Autoplay blocked until next user gesture
      });
    }

    if (this.playing) return true;
    this.playing = true;

    const now = ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(
      Math.max(0.0001, this.masterGain.gain.value),
      now
    );
    this.masterGain.gain.exponentialRampToValueAtTime(0.55, now + 2.2);

    this.playNextChord();
    this.chordTimer = window.setInterval(() => {
      this.playNextChord();
    }, 4800);

    this.arpTimer = window.setInterval(() => {
      this.playNextArpNote();
    }, 680);

    this.emit();
    return true;
  }

  public stop(): void {
    if (typeof window !== "undefined") {
      if (this.chordTimer !== null) {
        window.clearInterval(this.chordTimer);
        this.chordTimer = null;
      }
      if (this.arpTimer !== null) {
        window.clearInterval(this.arpTimer);
        this.arpTimer = null;
      }
    }
    this.playing = false;

    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(
        Math.max(0.0001, this.masterGain.gain.value),
        now
      );
      this.masterGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.6);
    }

    this.emit();
  }

  private getProgression(): ChordVoicing[] {
    if (this.mood === "adventure") return ADVENTURE_PROGRESSION;
    if (this.mood === "sanctuary") return SANCTUARY_PROGRESSION;
    return OVERWORLD_PROGRESSION;
  }

  private playNextChord(): void {
    if (!this.playing || this.muted) return;
    const ctx = this.ctx;
    if (!ctx || ctx.state !== "running" || !this.dryBus || !this.wetBus) return;

    const prog = this.getProgression();
    const chord = prog[this.chordIndex % prog.length]!;
    this.chordIndex = (this.chordIndex + 1) % prog.length;

    const now = ctx.currentTime;
    const duration = 5.4;

    // Warm sub-bass drone
    const subOsc = ctx.createOscillator();
    const subGain = ctx.createGain();
    subOsc.type = "sine";
    subOsc.frequency.setValueAtTime(chord.bass, now);
    subGain.gain.setValueAtTime(0.0001, now);
    subGain.gain.linearRampToValueAtTime(0.24, now + 1.4);
    subGain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    subOsc.connect(subGain);
    subGain.connect(this.dryBus);
    subOsc.start(now);
    subOsc.stop(now + duration + 0.1);

    // Lush detuned pad voices
    for (const freq of chord.pad) {
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(this.mood === "sanctuary" ? 560 : 720, now);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(0.095, now + 1.8);
      env.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      const oscA = ctx.createOscillator();
      oscA.type = "triangle";
      oscA.frequency.setValueAtTime(freq, now);
      oscA.detune.setValueAtTime(-6, now);

      const oscB = ctx.createOscillator();
      oscB.type = "sine";
      oscB.frequency.setValueAtTime(freq, now);
      oscB.detune.setValueAtTime(6, now);

      oscA.connect(filter);
      oscB.connect(filter);
      filter.connect(env);
      env.connect(this.dryBus);
      env.connect(this.wetBus);

      oscA.start(now);
      oscB.start(now);
      oscA.stop(now + duration + 0.15);
      oscB.stop(now + duration + 0.15);
    }
  }

  private playNextArpNote(): void {
    if (!this.playing || this.muted) return;
    const ctx = this.ctx;
    if (!ctx || ctx.state !== "running" || !this.dryBus || !this.wetBus) return;

    // Leave gentle breathing room so it feels organic rather than mechanical
    if (this.arpStep % 7 === 3 || this.arpStep % 11 === 9) {
      this.arpStep += 1;
      return;
    }

    const prog = this.getProgression();
    const activeIdx = (this.chordIndex + prog.length - 1) % prog.length;
    const chord = prog[activeIdx]!;

    const pattern = [0, 2, 1, 4, 3, 2, 4, 1];
    const noteIdx = pattern[this.arpStep % pattern.length]! % chord.arp.length;
    const freq = chord.arp[noteIdx]!;
    this.arpStep += 1;

    const now = ctx.currentTime;
    const decay = this.mood === "sanctuary" ? 2.1 : 1.7;

    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, now);

    const harmonic = ctx.createOscillator();
    harmonic.type = "triangle";
    harmonic.frequency.setValueAtTime(freq * 2, now);

    const harmGain = ctx.createGain();
    harmGain.gain.setValueAtTime(0.18, now);

    const env = ctx.createGain();
    const peak = this.mood === "adventure" ? 0.11 : 0.09;
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(peak, now + 0.025);
    env.gain.exponentialRampToValueAtTime(0.0001, now + decay);

    osc.connect(env);
    harmonic.connect(harmGain);
    harmGain.connect(env);
    env.connect(this.dryBus);
    env.connect(this.wetBus);

    osc.start(now);
    harmonic.start(now);
    osc.stop(now + decay + 0.05);
    harmonic.stop(now + decay + 0.05);
  }
}

export const questMusic = new QuestAmbientMusic();
