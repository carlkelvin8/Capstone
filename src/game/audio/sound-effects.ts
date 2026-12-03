"use client";

const STORAGE_KEY = "questlearn:sfx-muted";

type SfxListener = (muted: boolean) => void;

type AudioContextConstructor = typeof AudioContext;

function resolveAudioContextClass(): AudioContextConstructor | null {
  if (typeof window === "undefined") return null;
  const win = window as Window & {
    webkitAudioContext?: AudioContextConstructor;
  };
  return window.AudioContext ?? win.webkitAudioContext ?? null;
}

/**
 * Zero-dependency Web Audio synthesizer for 2D quest, combat, healing, and
 * arcade activities. Safe in SSR and headless test environments.
 */
export class QuestSoundEffects {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;
  private hydrated = false;
  private pressureTimer: number | null = null;
  private pressureLevel: 0 | 1 | 2 | 3 = 0;
  private readonly listeners = new Set<SfxListener>();

  private ensureHydrated(): void {
    if (this.hydrated || typeof window === "undefined") return;
    this.hydrated = true;
    try {
      this.muted = window.localStorage.getItem(STORAGE_KEY) === "1";
    } catch {
      this.muted = false;
    }
  }

  public isMuted(): boolean {
    this.ensureHydrated();
    return this.muted;
  }

  public setMuted(next: boolean): void {
    this.ensureHydrated();
    this.muted = next;
    if (next) {
      this.stopPressureLoop();
    }
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(STORAGE_KEY, next ? "1" : "0");
      } catch {
        // Ignore storage errors in private mode
      }
    }
    for (const fn of [...this.listeners]) {
      fn(this.muted);
    }
  }

  public toggleMuted(): boolean {
    const next = !this.isMuted();
    this.setMuted(next);
    if (!next) {
      this.questChime();
    }
    return next;
  }

  public subscribe(listener: SfxListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private getContext(): AudioContext | null {
    this.ensureHydrated();
    if (this.muted) return null;

    if (!this.ctx) {
      const Ctor = resolveAudioContextClass();
      if (!Ctor) return null;
      try {
        this.ctx = new Ctor();
      } catch {
        return null;
      }
    }

    if (this.ctx.state === "suspended") {
      void this.ctx.resume().catch(() => undefined);
    }
    return this.ctx;
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const length = Math.floor(ctx.sampleRate * 0.5);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
    return buffer;
  }

  private playTone(opts: {
    ctx: AudioContext;
    type: OscillatorType;
    startFreq: number;
    endFreq?: number;
    startTime: number;
    duration: number;
    gain: number;
  }): void {
    const { ctx, type, startFreq, endFreq, startTime, duration, gain } = opts;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, startFreq), startTime);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(20, endFreq),
        startTime + duration
      );
    }

    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(gain, startTime + Math.min(0.014, duration * 0.25));
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(env);
    env.connect(ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  private playNoiseBurst(opts: {
    ctx: AudioContext;
    startTime: number;
    duration: number;
    gain: number;
    filterFreq: number;
    filterType?: BiquadFilterType;
  }): void {
    const { ctx, startTime, duration, gain, filterFreq, filterType = "bandpass" } =
      opts;
    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(filterFreq, startTime);

    const env = ctx.createGain();
    env.gain.setValueAtTime(gain, startTime);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    src.connect(filter);
    filter.connect(env);
    env.connect(ctx.destination);
    src.start(startTime);
    src.stop(startTime + duration + 0.02);
  }

  /** Mario / Flappy jump & mid-air boost hop */
  public jump(midAir = false): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    this.playTone({
      ctx,
      type: "triangle",
      startFreq: midAir ? 310 : 230,
      endFreq: midAir ? 690 : 540,
      startTime: t,
      duration: 0.14,
      gain: 0.14,
    });
  }

  /** Bumping a [?] or golden [★] pop-up question block */
  public blockPop(isHard = false): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    if (isHard) {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, idx) => {
        this.playTone({
          ctx,
          type: "triangle",
          startFreq: freq,
          startTime: t + idx * 0.055,
          duration: 0.16,
          gain: 0.14,
        });
      });
    } else {
      // Classic 2-note coin/mystery pop (B5 -> E6)
      this.playTone({
        ctx,
        type: "square",
        startFreq: 987.77,
        startTime: t,
        duration: 0.075,
        gain: 0.09,
      });
      this.playTone({
        ctx,
        type: "square",
        startFreq: 1318.51,
        startTime: t + 0.075,
        duration: 0.22,
        gain: 0.09,
      });
    }
  }

  /** Hero weapon slash / arcane projectile launch */
  public attackLaunch(isSpecial = false): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    this.playNoiseBurst({
      ctx,
      startTime: t,
      duration: isSpecial ? 0.28 : 0.16,
      gain: isSpecial ? 0.16 : 0.11,
      filterFreq: isSpecial ? 1400 : 1900,
    });
    this.playTone({
      ctx,
      type: "sawtooth",
      startFreq: isSpecial ? 280 : 420,
      endFreq: isSpecial ? 920 : 680,
      startTime: t,
      duration: isSpecial ? 0.26 : 0.14,
      gain: 0.11,
    });
  }

  /** Heavy 2D impact crunch when striking the Kalaban villain */
  public hitVillain(isSpecial = false): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    // Sub-bass punch
    this.playTone({
      ctx,
      type: "sine",
      startFreq: isSpecial ? 195 : 155,
      endFreq: 42,
      startTime: t,
      duration: isSpecial ? 0.34 : 0.22,
      gain: isSpecial ? 0.28 : 0.22,
    });
    // Crunch noise burst
    this.playNoiseBurst({
      ctx,
      startTime: t,
      duration: isSpecial ? 0.28 : 0.18,
      gain: isSpecial ? 0.22 : 0.16,
      filterFreq: 920,
      filterType: "lowpass",
    });
    // Bright RPG hit confirm spark
    this.playTone({
      ctx,
      type: "triangle",
      startFreq: isSpecial ? 659.25 : 523.25,
      endFreq: isSpecial ? 1318.51 : 880,
      startTime: t + 0.02,
      duration: 0.18,
      gain: 0.14,
    });
  }

  /** Sparkling RPG healing / heart-restoration chime */
  public heal(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const arp = [587.33, 739.99, 880, 1174.66, 1479.98]; // D major radiant shimmer
    arp.forEach((freq, i) => {
      this.playTone({
        ctx,
        type: "sine",
        startFreq: freq,
        endFreq: freq * 1.015,
        startTime: t + i * 0.065,
        duration: 0.28,
        gain: 0.13,
      });
      this.playTone({
        ctx,
        type: "triangle",
        startFreq: freq * 0.5,
        startTime: t + i * 0.065,
        duration: 0.22,
        gain: 0.07,
      });
    });
  }

  /** Deep demonic Kalaban roar & tritone growl */
  public bossRoar(intense = false): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const dur = intense ? 0.56 : 0.42;

    // Sub-bass demonic rumble + ominous tritone (A1 + Eb2)
    this.playTone({
      ctx,
      type: "sawtooth",
      startFreq: intense ? 78 : 68,
      endFreq: 34,
      startTime: t,
      duration: dur,
      gain: intense ? 0.16 : 0.12,
    });
    this.playTone({
      ctx,
      type: "sawtooth",
      startFreq: intense ? 110 : 96,
      endFreq: 48,
      startTime: t + 0.02,
      duration: dur * 0.9,
      gain: intense ? 0.12 : 0.09,
    });
    this.playNoiseBurst({
      ctx,
      startTime: t,
      duration: dur * 0.85,
      gain: intense ? 0.18 : 0.13,
      filterFreq: intense ? 520 : 410,
      filterType: "lowpass",
    });
  }

  /** Intense demonic roar & dark counter-attack launch on wrong answer */
  public wrongCounter(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    this.bossRoar(true);
    // Dissonant tritone sting on top of the roar
    this.playTone({
      ctx,
      type: "square",
      startFreq: 185,
      endFreq: 82,
      startTime: t,
      duration: 0.3,
      gain: 0.12,
    });
    this.playTone({
      ctx,
      type: "sawtooth",
      startFreq: 130.8,
      endFreq: 61.7,
      startTime: t + 0.05,
      duration: 0.34,
      gain: 0.11,
    });
  }

  /** Single intense heartbeat + dark pressure drone pulse */
  public playPressureBeat(level: 1 | 2 | 3 = 1): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const gain = level === 3 ? 0.14 : level === 2 ? 0.1 : 0.075;

    // Lub-dub heartbeat sub-thump
    this.playTone({
      ctx,
      type: "sine",
      startFreq: level === 3 ? 88 : 74,
      endFreq: 36,
      startTime: t,
      duration: 0.13,
      gain,
    });
    this.playTone({
      ctx,
      type: "sine",
      startFreq: level === 3 ? 72 : 62,
      endFreq: 32,
      startTime: t + 0.14,
      duration: 0.16,
      gain: gain * 0.85,
    });

    // Subtle demonic sub-growl + tense clock tick under high pressure
    if (level >= 2) {
      this.playTone({
        ctx,
        type: "sawtooth",
        startFreq: 55,
        endFreq: 49,
        startTime: t,
        duration: 0.28,
        gain: level === 3 ? 0.055 : 0.035,
      });
      this.playNoiseBurst({
        ctx,
        startTime: t + 0.01,
        duration: 0.04,
        gain: level === 3 ? 0.065 : 0.04,
        filterFreq: 1450,
        filterType: "bandpass",
      });
    }
  }

  /** Starts or updates the continuous quest pressure heartbeat loop */
  public setPressureLevel(level: 0 | 1 | 2 | 3): void {
    if (typeof window === "undefined" || /jsdom/i.test(navigator.userAgent)) {
      this.pressureLevel = 0;
      return;
    }
    this.ensureHydrated();
    if (this.muted || level === 0) {
      this.stopPressureLoop();
      return;
    }
    if (this.pressureLevel === level && this.pressureTimer !== null) {
      return;
    }

    this.stopPressureLoop();
    this.pressureLevel = level;
    const intervalMs = level === 3 ? 440 : level === 2 ? 660 : 980;
    this.playPressureBeat(level);
    this.pressureTimer = window.setInterval(() => {
      if (this.muted || this.pressureLevel === 0) {
        this.stopPressureLoop();
        return;
      }
      this.playPressureBeat(this.pressureLevel);
    }, intervalMs);
  }

  public stopPressureLoop(): void {
    this.pressureLevel = 0;
    if (this.pressureTimer !== null && typeof window !== "undefined") {
      window.clearInterval(this.pressureTimer);
      this.pressureTimer = null;
    }
  }

  /** Hero struck by Kalaban counter-attack or obstacle (-1 heart) */
  public heroHurt(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    this.playNoiseBurst({
      ctx,
      startTime: t,
      duration: 0.22,
      gain: 0.18,
      filterFreq: 680,
      filterType: "lowpass",
    });
    this.playTone({
      ctx,
      type: "sawtooth",
      startFreq: 310,
      endFreq: 95,
      startTime: t,
      duration: 0.24,
      gain: 0.16,
    });
  }

  /** Chain explosions + triumphant victory fanfare when Kalaban hits 0 XP */
  public bossDefeat(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    // 4 rapid mini-explosion rumbles
    for (let i = 0; i < 4; i += 1) {
      const bt = t + i * 0.12;
      this.playNoiseBurst({
        ctx,
        startTime: bt,
        duration: 0.16,
        gain: 0.16,
        filterFreq: 620,
        filterType: "lowpass",
      });
      this.playTone({
        ctx,
        type: "sine",
        startFreq: 140 - i * 15,
        endFreq: 38,
        startTime: bt,
        duration: 0.16,
        gain: 0.18,
      });
    }

    // Classic RPG Victory Fanfare after explosions
    const fanfare: Array<[number, number, number]> = [
      [523.25, 0.48, 0.11],
      [523.25, 0.61, 0.11],
      [523.25, 0.74, 0.11],
      [659.25, 0.88, 0.22],
      [587.33, 1.12, 0.18],
      [783.99, 1.32, 0.42],
    ];
    for (const [freq, offset, dur] of fanfare) {
      this.playTone({
        ctx,
        type: "triangle",
        startFreq: freq,
        startTime: t + offset,
        duration: dur,
        gain: 0.15,
      });
    }
  }

  /** Hero knocked out (0 hearts remaining) */
  public gameOver(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const notes = [392.0, 369.99, 349.23, 311.13];
    notes.forEach((freq, idx) => {
      this.playTone({
        ctx,
        type: "triangle",
        startFreq: freq,
        endFreq: idx === notes.length - 1 ? freq * 0.88 : freq,
        startTime: t + idx * 0.16,
        duration: idx === notes.length - 1 ? 0.42 : 0.15,
        gain: 0.14,
      });
    });
  }

  /** Reset Scene [R] teleport chime */
  public resetScene(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    [392.0, 523.25, 783.99].forEach((freq, idx) => {
      this.playTone({
        ctx,
        type: "sine",
        startFreq: freq,
        startTime: t + idx * 0.055,
        duration: 0.16,
        gain: 0.12,
      });
    });
  }

  /** Quest step / dialogue / reward chime */
  public questChime(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
      this.playTone({
        ctx,
        type: "sine",
        startFreq: freq,
        startTime: t + idx * 0.06,
        duration: 0.22,
        gain: 0.12,
      });
    });
  }
}

export const questSfx = new QuestSoundEffects();
