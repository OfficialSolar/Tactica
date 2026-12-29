import { VolumeSettings } from '../types/chess';
import { triggerHaptic } from './haptics';

export type SoundCategory = 'moves' | 'puzzles' | 'events';

export const DEFAULT_VOLUME_SETTINGS: VolumeSettings = {
  muted: false,
  master: 0.85,
  moves: 0.9,
  puzzles: 0.85,
  events: 0.45,
};

const PUZZLE_COMPLETE_GAIN = 0.42;
const EVENTS_GAIN_TRIM = 0.58;

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.max(0, Math.min(1, v));
}

function jitter(amount = 0.02): number {
  return 1 + (Math.random() * 2 - 1) * amount;
}

interface ActivePuzzleComplete {
  bus: GainNode;
  nodes: AudioScheduledSourceNode[];
  cleanupTimer: number | null;
}

interface WoodThockOptions {
  freqStart: number;
  freqEnd: number;
  bodyDuration: number;
  bodyGain: number;
  cavityRatio?: number;
  cavityGain?: number;
  tapFreq: number;
  tapQ: number;
  tapDuration: number;
  tapGain: number;
  organic?: boolean;
}

interface ToneOptions {
  type?: OscillatorType;
  freqStart: number;
  freqEnd?: number;
  attack?: number;
  duration: number;
  gain: number;
  filterFreq?: number;
  filterType?: BiquadFilterType;
  filterQ?: number;
}

/**
 * 100% original procedural Web Audio API sound engine.
 * Synthesizes warm, tactile Staunton wood-on-board clicks, harmonic check/promotion
 * chimes, marimba-like puzzle completion chords, and restrained event cues with zero
 * network fetches or external audio assets.
 *
 * Routed through three category GainNodes (moves, puzzles, events) into a master
 * GainNode and a gentle safety DynamicsCompressorNode to prevent clipping on overlaps.
 */
class SoundEngine {
  private settings: VolumeSettings = { ...DEFAULT_VOLUME_SETTINGS };
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private categoryGains: Record<SoundCategory, GainNode> | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private activePuzzleCompletes: ActivePuzzleComplete[] = [];
  private puzzleCompleteSeq = 0;
  private preloaded = false;
  private solveToggle = false;
  private unlockListenersBound = false;
  private hasUserGesture = false;

  constructor() {
    this.bindGestureUnlock();
  }

  private configureAudioSession(): void {
    try {
      const nav = navigator as unknown as { audioSession?: { type: string } };
      if (nav?.audioSession && nav.audioSession.type !== 'playback') {
        nav.audioSession.type = 'playback';
      }
    } catch {
      // Ignore if AudioSession API is unsupported
    }
  }

  private unlockContextNow(): AudioContext | null {
    this.configureAudioSession();
    const ctx = this.ensureContext();
    if (!ctx) return null;

    if (ctx.state !== 'running') {
      ctx.resume().catch(() => {
        // Ignore resume errors
      });
    }

    // Play a 1-sample silent buffer inside the gesture to unlock iOS WebKit audio output
    try {
      const silent = ctx.createBuffer(1, 1, 22050);
      const src = ctx.createBufferSource();
      src.buffer = silent;
      src.connect(ctx.destination);
      src.start(0);
    } catch {
      // Ignore silent unlock failure
    }

    return ctx;
  }

  private bindGestureUnlock(): void {
    if (typeof window === 'undefined' || this.unlockListenersBound) return;
    this.unlockListenersBound = true;

    const unlock = () => {
      this.hasUserGesture = true;
      if (!this.ctx || this.ctx.state !== 'running') {
        this.unlockContextNow();
      }
      if (!this.preloaded) {
        this.preload();
      }
    };

    window.addEventListener('pointerdown', unlock, { capture: true, passive: true });
    window.addEventListener('pointerup', unlock, { capture: true, passive: true });
    window.addEventListener('click', unlock, { capture: true, passive: true });
    window.addEventListener('touchstart', unlock, { capture: true, passive: true });
    window.addEventListener('touchend', unlock, { capture: true, passive: true });
    window.addEventListener('keydown', unlock, { capture: true, passive: true });

    // Re-resume after returning from lock screen / background tab (especially iOS PWA)
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && this.ctx && this.ctx.state !== 'running') {
        this.ctx.resume().catch(() => {
          // Will resume on next pointer/key gesture
        });
      }
    });
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (this.ctx) return this.ctx;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    try {
      const ctx = new AudioCtx();
      const master = ctx.createGain();
      const moves = ctx.createGain();
      const puzzles = ctx.createGain();
      const events = ctx.createGain();
      const compressor = ctx.createDynamicsCompressor();

      compressor.threshold.value = -4;
      compressor.knee.value = 10;
      compressor.ratio.value = 5;
      compressor.attack.value = 0.002;
      compressor.release.value = 0.08;

      const masterVal = this.settings.muted ? 0 : this.settings.master;
      master.gain.value = masterVal;
      moves.gain.value = this.settings.moves;
      puzzles.gain.value = this.settings.puzzles;
      events.gain.value = this.settings.events;

      moves.connect(master);
      puzzles.connect(master);
      events.connect(master);
      master.connect(compressor);
      compressor.connect(ctx.destination);

      this.ctx = ctx;
      this.masterGain = master;
      this.categoryGains = { moves, puzzles, events };
      this.ensureNoiseBuffer(ctx);
      return ctx;
    } catch {
      return null;
    }
  }

  private ensureNoiseBuffer(ctx: AudioContext): AudioBuffer | null {
    if (this.noiseBuffer) return this.noiseBuffer;
    try {
      const length = Math.max(1, Math.floor(ctx.sampleRate * 0.25));
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      // Warm slightly shaped noise (subtle 1-pole blend) for realistic wood grain transients
      let prev = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        data[i] = white * 0.72 + prev * 0.28;
        prev = white;
      }
      this.noiseBuffer = buffer;
      return buffer;
    } catch {
      return null;
    }
  }

  private applyGains(): void {
    if (!this.ctx || !this.masterGain || !this.categoryGains) return;
    const masterVal = this.settings.muted ? 0 : this.settings.master;
    if (this.ctx.state !== 'running') {
      this.masterGain.gain.value = masterVal;
      this.categoryGains.moves.gain.value = this.settings.moves;
      this.categoryGains.puzzles.gain.value = this.settings.puzzles;
      this.categoryGains.events.gain.value = this.settings.events;
      return;
    }
    const now = this.ctx.currentTime;
    const apply = (param: AudioParam, val: number) => {
      param.cancelScheduledValues(now);
      param.setValueAtTime(val, now);
    };
    apply(this.masterGain.gain, masterVal);
    apply(this.categoryGains.moves.gain, this.settings.moves);
    apply(this.categoryGains.puzzles.gain, this.settings.puzzles);
    apply(this.categoryGains.events.gain, this.settings.events);
  }

  setVolumeSettings(next: VolumeSettings): void {
    this.settings = {
      muted: Boolean(next.muted),
      master: clamp01(next.master),
      moves: clamp01(next.moves),
      puzzles: clamp01(next.puzzles),
      events: clamp01(next.events),
    };
    this.applyGains();
    if (this.settings.muted) {
      this.stopPuzzleComplete();
    }
  }

  getVolumeSettings(): VolumeSettings {
    return { ...this.settings };
  }

  /** Pre-initialize the AudioContext and cached noise buffer for zero-latency playback */
  preload(): void {
    if (this.preloaded || typeof window === 'undefined') return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.preloaded = true;
    this.ensureNoiseBuffer(ctx);
  }

  /** Immediately stop and fade out any active puzzle-complete chime cleanly */
  stopPuzzleComplete(): void {
    this.puzzleCompleteSeq += 1;
    if (this.activePuzzleCompletes.length === 0) return;
    const items = this.activePuzzleCompletes.splice(0);
    const ctx = this.ctx;
    const now = ctx ? ctx.currentTime : 0;

    for (const item of items) {
      if (item.cleanupTimer !== null && typeof window !== 'undefined') {
        window.clearTimeout(item.cleanupTimer);
      }
      try {
        item.bus.gain.cancelScheduledValues(now);
        item.bus.gain.setValueAtTime(Math.max(0.0001, item.bus.gain.value), now);
        item.bus.gain.linearRampToValueAtTime(0.0001, now + 0.012);
      } catch {
        // Ignore fade errors
      }
      for (const node of item.nodes) {
        try {
          node.stop(now + 0.018);
        } catch {
          // Node may have already ended
        }
      }
      if (typeof window !== 'undefined') {
        window.setTimeout(() => {
          for (const node of item.nodes) {
            try {
              node.disconnect();
            } catch {
              // Ignore
            }
          }
          try {
            item.bus.disconnect();
          } catch {
            // Ignore
          }
        }, 40);
      }
    }
  }

  private dispatch(
    category: SoundCategory,
    synth: (ctx: AudioContext, dest: AudioNode, now: number) => void
  ): void {
    if (typeof window === 'undefined' || this.settings.muted) return;
    if (this.settings.master <= 0.005 || this.settings[category] <= 0.005) return;

    // Avoid creating a permanently suspended AudioContext before the user has interacted
    if (!this.hasUserGesture && !this.ctx) {
      return;
    }

    this.configureAudioSession();
    const ctx = this.ensureContext();
    if (!ctx || !this.categoryGains) return;
    this.preloaded = true;
    const dest = this.categoryGains[category];

    if (ctx.state === 'running') {
      try {
        synth(ctx, dest, ctx.currentTime);
      } catch {
        // Ignore Web Audio scheduling errors
      }
      return;
    }

    ctx
      .resume()
      .then(() => {
        if (ctx.state === 'running') {
          this.applyGains();
          try {
            synth(ctx, dest, ctx.currentTime);
          } catch {
            // Ignore Web Audio scheduling errors
          }
        }
      })
      .catch(() => {
        // Ignore autoplay rejection
      });
  }

  private createNoiseBurst(
    ctx: AudioContext,
    dest: AudioNode,
    startTime: number,
    opts: {
      freq: number;
      q: number;
      duration: number;
      gain: number;
      type?: BiquadFilterType;
    },
    tracker?: AudioScheduledSourceNode[]
  ): void {
    const buffer = this.ensureNoiseBuffer(ctx);
    if (!buffer) return;

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = opts.type ?? 'bandpass';
    filter.frequency.setValueAtTime(opts.freq, startTime);
    filter.Q.setValueAtTime(opts.q, startTime);

    const env = ctx.createGain();
    const safeGain = Math.max(0.0001, opts.gain);
    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(safeGain, startTime + 0.0012);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + opts.duration);

    src.connect(filter);
    filter.connect(env);
    env.connect(dest);

    // Random offset into noise buffer so every wood knock has a fresh transient texture
    const maxOffset = Math.max(0, buffer.duration - opts.duration - 0.01);
    const offset = maxOffset > 0 ? Math.random() * maxOffset : 0;

    src.onended = () => {
      try {
        src.disconnect();
        filter.disconnect();
        env.disconnect();
      } catch {
        // Ignore
      }
    };

    src.start(startTime, offset, opts.duration + 0.01);
    if (tracker) tracker.push(src);
  }

  private playTone(
    ctx: AudioContext,
    dest: AudioNode,
    startTime: number,
    opts: ToneOptions,
    tracker?: AudioScheduledSourceNode[]
  ): void {
    const osc = ctx.createOscillator();
    osc.type = opts.type ?? 'sine';
    osc.frequency.setValueAtTime(opts.freqStart, startTime);
    if (opts.freqEnd !== undefined && opts.freqEnd !== opts.freqStart) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(20, opts.freqEnd),
        startTime + opts.duration
      );
    }

    const attack = opts.attack ?? 0.003;
    const env = ctx.createGain();
    const peak = Math.max(0.0001, opts.gain);
    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(peak, startTime + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + opts.duration);

    let filter: BiquadFilterNode | null = null;
    if (opts.filterFreq !== undefined) {
      filter = ctx.createBiquadFilter();
      filter.type = opts.filterType ?? 'lowpass';
      filter.frequency.setValueAtTime(opts.filterFreq, startTime);
      if (opts.filterQ !== undefined) {
        filter.Q.setValueAtTime(opts.filterQ, startTime);
      }
      osc.connect(filter);
      filter.connect(env);
    } else {
      osc.connect(env);
    }

    env.connect(dest);
    osc.onended = () => {
      try {
        osc.disconnect();
        if (filter) filter.disconnect();
        env.disconnect();
      } catch {
        // Ignore
      }
    };

    osc.start(startTime);
    osc.stop(startTime + opts.duration + 0.015);
    if (tracker) tracker.push(osc);
  }

  private playWoodThock(
    ctx: AudioContext,
    dest: AudioNode,
    startTime: number,
    opts: WoodThockOptions
  ): void {
    const pitchMod = opts.organic === false ? 1 : jitter(0.025);
    const tapMod = opts.organic === false ? 1 : jitter(0.04);

    // Primary hollow wooden body drop
    this.playTone(ctx, dest, startTime, {
      type: 'triangle',
      freqStart: opts.freqStart * pitchMod,
      freqEnd: opts.freqEnd * pitchMod,
      attack: 0.0014,
      duration: opts.bodyDuration,
      gain: opts.bodyGain,
      filterFreq: 760,
      filterType: 'lowpass',
    });

    // Secondary cavity warmth harmonic
    const cavityRatio = opts.cavityRatio ?? 2.08;
    const cavityGain = opts.cavityGain ?? opts.bodyGain * 0.24;
    if (cavityGain > 0.001) {
      this.playTone(ctx, dest, startTime, {
        type: 'sine',
        freqStart: opts.freqStart * cavityRatio * pitchMod,
        freqEnd: opts.freqEnd * 1.65 * pitchMod,
        attack: 0.001,
        duration: Math.max(0.022, opts.bodyDuration * 0.48),
        gain: cavityGain,
      });
    }

    // Crisp Staunton wood-on-board transient tap
    this.createNoiseBurst(ctx, dest, startTime, {
      freq: opts.tapFreq * tapMod,
      q: opts.tapQ,
      duration: opts.tapDuration,
      gain: opts.tapGain,
      type: 'bandpass',
    });
  }

  private playMarimbaNote(
    ctx: AudioContext,
    dest: AudioNode,
    startTime: number,
    freq: number,
    duration: number,
    gain: number,
    tracker?: AudioScheduledSourceNode[]
  ): void {
    // Fundamental warm sine body
    this.playTone(
      ctx,
      dest,
      startTime,
      {
        type: 'sine',
        freqStart: freq,
        attack: 0.003,
        duration,
        gain,
      },
      tracker
    );
    // Soft wood-bar overtone (filtered triangle octave/third touch)
    this.playTone(
      ctx,
      dest,
      startTime,
      {
        type: 'triangle',
        freqStart: freq * 2,
        attack: 0.002,
        duration: Math.max(0.055, duration * 0.36),
        gain: gain * 0.16,
        filterFreq: Math.min(4800, freq * 3.5),
        filterType: 'lowpass',
      },
      tracker
    );
    // Subtle mallet transient
    this.createNoiseBurst(
      ctx,
      dest,
      startTime,
      {
        freq: Math.min(3400, freq * 2.6),
        q: 3.0,
        duration: 0.011,
        gain: gain * 0.12,
        type: 'bandpass',
      },
      tracker
    );
  }

  private playPuzzleCompleteChord(variant: 1 | 2): void {
    // Stop any previous completion chime cleanly on fast puzzle switching
    this.stopPuzzleComplete();
    const seq = this.puzzleCompleteSeq;

    this.dispatch('puzzles', (ctx, dest, now) => {
      if (seq !== this.puzzleCompleteSeq) return;
      const bus = ctx.createGain();
      bus.gain.setValueAtTime(PUZZLE_COMPLETE_GAIN, now);
      bus.connect(dest);

      const nodes: AudioScheduledSourceNode[] = [];
      const freqs =
        variant === 1
          ? [523.25, 659.25, 783.99, 1046.5] // Warm C major arpeggio
          : [587.33, 739.99, 880.0, 1174.66]; // Bright D major arpeggio

      const stagger = 0.045;
      freqs.forEach((f, idx) => {
        const noteDuration = idx === freqs.length - 1 ? 0.28 : 0.2;
        const noteGain = idx === freqs.length - 1 ? 0.42 : 0.34;
        this.playMarimbaNote(ctx, bus, now + idx * stagger, f, noteDuration, noteGain, nodes);
      });

      const totalMs = Math.ceil((freqs.length * stagger + 0.36) * 1000);
      const record: ActivePuzzleComplete = { bus, nodes, cleanupTimer: null };
      this.activePuzzleCompletes.push(record);

      if (typeof window !== 'undefined') {
        record.cleanupTimer = window.setTimeout(() => {
          const i = this.activePuzzleCompletes.indexOf(record);
          if (i !== -1) this.activePuzzleCompletes.splice(i, 1);
          try {
            bus.disconnect();
          } catch {
            // Ignore
          }
        }, totalMs);
      }
    });
  }

  // ---- Move category ----
  playMove(): void {
    triggerHaptic('move');
    this.dispatch('moves', (ctx, dest, now) => {
      this.playWoodThock(ctx, dest, now, {
        freqStart: 192,
        freqEnd: 94,
        bodyDuration: 0.062,
        bodyGain: 0.62,
        tapFreq: 1680,
        tapQ: 2.0,
        tapDuration: 0.018,
        tapGain: 0.56,
      });
    });
  }

  playMoveOpponent(): void {
    triggerHaptic('move');
    this.dispatch('moves', (ctx, dest, now) => {
      this.playWoodThock(ctx, dest, now, {
        freqStart: 165,
        freqEnd: 82,
        bodyDuration: 0.064,
        bodyGain: 0.52,
        tapFreq: 1320,
        tapQ: 2.1,
        tapDuration: 0.018,
        tapGain: 0.44,
      });
    });
  }

  playCapture(): void {
    triggerHaptic('capture');
    this.dispatch('moves', (ctx, dest, now) => {
      // Crisp high-mid wooden strike transient
      this.playWoodThock(ctx, dest, now, {
        freqStart: 245,
        freqEnd: 108,
        bodyDuration: 0.044,
        bodyGain: 0.48,
        cavityRatio: 2.35,
        cavityGain: 0.18,
        tapFreq: 2250,
        tapQ: 1.7,
        tapDuration: 0.02,
        tapGain: 0.68,
      });
      // Fuller lower wood knock right behind it
      this.playWoodThock(ctx, dest, now + 0.015, {
        freqStart: 152,
        freqEnd: 68,
        bodyDuration: 0.072,
        bodyGain: 0.66,
        cavityRatio: 1.9,
        cavityGain: 0.16,
        tapFreq: 1180,
        tapQ: 1.9,
        tapDuration: 0.022,
        tapGain: 0.48,
      });
      // Tiny wood rattle tail
      this.createNoiseBurst(ctx, dest, now + 0.042, {
        freq: 2700,
        q: 2.4,
        duration: 0.016,
        gain: 0.14,
        type: 'bandpass',
      });
    });
  }

  playCheck(): void {
    triggerHaptic('check');
    this.dispatch('moves', (ctx, dest, now) => {
      // Grounded wood click
      this.playWoodThock(ctx, dest, now, {
        freqStart: 205,
        freqEnd: 96,
        bodyDuration: 0.056,
        bodyGain: 0.56,
        tapFreq: 1850,
        tapQ: 1.9,
        tapDuration: 0.018,
        tapGain: 0.52,
      });
      // Restrained warm crystalline ping (B5 + F#6 fifth harmonic)
      this.playTone(ctx, dest, now + 0.008, {
        type: 'sine',
        freqStart: 987.77,
        attack: 0.004,
        duration: 0.19,
        gain: 0.2,
      });
      this.playTone(ctx, dest, now + 0.008, {
        type: 'triangle',
        freqStart: 1479.98,
        attack: 0.003,
        duration: 0.125,
        gain: 0.075,
        filterFreq: 3200,
        filterType: 'lowpass',
      });
    });
  }

  playCastle(): void {
    triggerHaptic('move');
    this.dispatch('moves', (ctx, dest, now) => {
      // King placement
      this.playWoodThock(ctx, dest, now, {
        freqStart: 186,
        freqEnd: 88,
        bodyDuration: 0.06,
        bodyGain: 0.56,
        tapFreq: 1580,
        tapQ: 2.0,
        tapDuration: 0.018,
        tapGain: 0.52,
      });
      // Rook hop ~72ms later
      this.playWoodThock(ctx, dest, now + 0.072, {
        freqStart: 172,
        freqEnd: 82,
        bodyDuration: 0.06,
        bodyGain: 0.52,
        tapFreq: 1820,
        tapQ: 2.0,
        tapDuration: 0.017,
        tapGain: 0.48,
      });
    });
  }

  playPromote(): void {
    triggerHaptic('capture');
    this.dispatch('moves', (ctx, dest, now) => {
      // Crisp wooden tap
      this.playWoodThock(ctx, dest, now, {
        freqStart: 204,
        freqEnd: 98,
        bodyDuration: 0.052,
        bodyGain: 0.52,
        tapFreq: 1920,
        tapQ: 1.9,
        tapDuration: 0.017,
        tapGain: 0.5,
      });
      // Uplifting ascending two-note harmonic chime (D5 -> A5)
      this.playMarimbaNote(ctx, dest, now + 0.025, 587.33, 0.17, 0.24);
      this.playMarimbaNote(ctx, dest, now + 0.085, 880.0, 0.24, 0.28);
    });
  }

  playPremove(): void {
    this.dispatch('moves', (ctx, dest, now) => {
      // Quiet crisp micro-tick
      this.playTone(ctx, dest, now, {
        type: 'sine',
        freqStart: 520,
        freqEnd: 310,
        attack: 0.001,
        duration: 0.022,
        gain: 0.14,
      });
      this.createNoiseBurst(ctx, dest, now, {
        freq: 2550,
        q: 2.8,
        duration: 0.011,
        gain: 0.22,
        type: 'bandpass',
      });
    });
  }

  playIllegal(): void {
    triggerHaptic('wrong');
    this.dispatch('moves', (ctx, dest, now) => {
      // Soft muted dull double-thud
      this.playTone(ctx, dest, now, {
        type: 'triangle',
        freqStart: 142,
        freqEnd: 94,
        attack: 0.004,
        duration: 0.062,
        gain: 0.34,
        filterFreq: 380,
        filterType: 'lowpass',
      });
      this.playTone(ctx, dest, now + 0.072, {
        type: 'triangle',
        freqStart: 118,
        freqEnd: 78,
        attack: 0.004,
        duration: 0.072,
        gain: 0.28,
        filterFreq: 320,
        filterType: 'lowpass',
      });
    });
  }

  // ---- Puzzle category ----
  playCorrect(): void {
    triggerHaptic('move');
    this.dispatch('puzzles', (ctx, dest, now) => {
      // Subtle crisp bright wood-bell tap
      this.playWoodThock(ctx, dest, now, {
        freqStart: 210,
        freqEnd: 110,
        bodyDuration: 0.044,
        bodyGain: 0.34,
        tapFreq: 2100,
        tapQ: 2.2,
        tapDuration: 0.014,
        tapGain: 0.28,
      });
      this.playMarimbaNote(ctx, dest, now + 0.008, 783.99, 0.15, 0.24);
    });
  }

  playSuccess(): void {
    triggerHaptic('success');
    this.solveToggle = !this.solveToggle;
    this.playPuzzleCompleteChord(this.solveToggle ? 1 : 2);
  }

  playWrong(): void {
    triggerHaptic('wrong');
    this.dispatch('puzzles', (ctx, dest, now) => {
      // Gentle muted low descending interval (Eb4 -> B3, ~180ms total)
      this.playTone(ctx, dest, now, {
        type: 'triangle',
        freqStart: 311.13,
        freqEnd: 302.0,
        attack: 0.006,
        duration: 0.09,
        gain: 0.28,
        filterFreq: 680,
        filterType: 'lowpass',
      });
      this.playTone(ctx, dest, now + 0.072, {
        type: 'triangle',
        freqStart: 246.94,
        freqEnd: 230.0,
        attack: 0.006,
        duration: 0.12,
        gain: 0.26,
        filterFreq: 560,
        filterType: 'lowpass',
      });
    });
  }

  playIncorrect(): void {
    triggerHaptic('wrong');
    this.dispatch('puzzles', (ctx, dest, now) => {
      // Softer single muted descending nudge
      this.playTone(ctx, dest, now, {
        type: 'triangle',
        freqStart: 293.66,
        freqEnd: 220.0,
        attack: 0.005,
        duration: 0.14,
        gain: 0.24,
        filterFreq: 620,
        filterType: 'lowpass',
      });
    });
  }

  playLessonPass(): void {
    this.dispatch('puzzles', (ctx, dest, now) => {
      // Warm ascending major cadence
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((f, i) => {
        this.playMarimbaNote(ctx, dest, now + i * 0.068, f, i === 3 ? 0.34 : 0.2, 0.22);
      });
    });
  }

  playLessonFail(): void {
    this.dispatch('puzzles', (ctx, dest, now) => {
      // Gentle low two-note sigh
      this.playTone(ctx, dest, now, {
        type: 'triangle',
        freqStart: 220.0,
        attack: 0.008,
        duration: 0.16,
        gain: 0.24,
        filterFreq: 540,
        filterType: 'lowpass',
      });
      this.playTone(ctx, dest, now + 0.11, {
        type: 'triangle',
        freqStart: 174.61,
        freqEnd: 164.81,
        attack: 0.008,
        duration: 0.22,
        gain: 0.22,
        filterFreq: 460,
        filterType: 'lowpass',
      });
    });
  }

  // ---- Events & Alerts category ----
  playAchievement(): void {
    this.dispatch('events', (ctx, dest, now) => {
      // Warm shimmering major-9th bell arpeggio
      const notes = [523.25, 659.25, 783.99, 987.77, 1174.66];
      notes.forEach((f, i) => {
        const gain = EVENTS_GAIN_TRIM * (i === notes.length - 1 ? 0.34 : 0.28);
        this.playMarimbaNote(ctx, dest, now + i * 0.056, f, i === notes.length - 1 ? 0.42 : 0.22, gain);
      });
    });
  }

  playGameStart(): void {
    this.dispatch('events', (ctx, dest, now) => {
      // Crisp double warm readiness cue (E4 -> B4)
      this.playMarimbaNote(ctx, dest, now, 329.63, 0.14, EVENTS_GAIN_TRIM * 0.42);
      this.playMarimbaNote(ctx, dest, now + 0.075, 493.88, 0.22, EVENTS_GAIN_TRIM * 0.46);
    });
  }

  playGameEnd(): void {
    triggerHaptic('end');
    this.dispatch('events', (ctx, dest, now) => {
      // Calm resolute two-note drop (G4 -> C4)
      this.playTone(ctx, dest, now, {
        type: 'triangle',
        freqStart: 392.0,
        attack: 0.006,
        duration: 0.18,
        gain: EVENTS_GAIN_TRIM * 0.36,
        filterFreq: 1200,
        filterType: 'lowpass',
      });
      this.playTone(ctx, dest, now + 0.095, {
        type: 'triangle',
        freqStart: 261.63,
        attack: 0.006,
        duration: 0.28,
        gain: EVENTS_GAIN_TRIM * 0.38,
        filterFreq: 900,
        filterType: 'lowpass',
      });
    });
  }

  playGameWin(): void {
    triggerHaptic('success');
    this.dispatch('events', (ctx, dest, now) => {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((f, i) => {
        this.playMarimbaNote(
          ctx,
          dest,
          now + i * 0.062,
          f,
          i === notes.length - 1 ? 0.38 : 0.2,
          EVENTS_GAIN_TRIM * 0.38
        );
      });
    });
  }

  playGameLose(): void {
    triggerHaptic('wrong');
    this.dispatch('events', (ctx, dest, now) => {
      const notes = [293.66, 261.63, 220.0];
      notes.forEach((f, i) => {
        this.playTone(ctx, dest, now + i * 0.095, {
          type: 'triangle',
          freqStart: f,
          freqEnd: i === 2 ? f * 0.96 : f,
          attack: 0.008,
          duration: i === 2 ? 0.28 : 0.16,
          gain: EVENTS_GAIN_TRIM * 0.36,
          filterFreq: 720,
          filterType: 'lowpass',
        });
      });
    });
  }

  playGameDraw(): void {
    triggerHaptic('end');
    this.dispatch('events', (ctx, dest, now) => {
      // Neutral calm suspended fifth (D4 + A4)
      this.playTone(ctx, dest, now, {
        type: 'sine',
        freqStart: 293.66,
        attack: 0.01,
        duration: 0.3,
        gain: EVENTS_GAIN_TRIM * 0.32,
      });
      this.playTone(ctx, dest, now + 0.02, {
        type: 'sine',
        freqStart: 440.0,
        attack: 0.01,
        duration: 0.3,
        gain: EVENTS_GAIN_TRIM * 0.28,
      });
    });
  }

  playEventStart(): void {
    this.dispatch('events', (ctx, dest, now) => {
      this.playMarimbaNote(ctx, dest, now, 698.46, 0.14, EVENTS_GAIN_TRIM * 0.34);
      this.playMarimbaNote(ctx, dest, now + 0.075, 1046.5, 0.22, EVENTS_GAIN_TRIM * 0.36);
    });
  }

  playEventEnd(): void {
    this.dispatch('events', (ctx, dest, now) => {
      this.playMarimbaNote(ctx, dest, now, 1046.5, 0.14, EVENTS_GAIN_TRIM * 0.32);
      this.playMarimbaNote(ctx, dest, now + 0.075, 698.46, 0.24, EVENTS_GAIN_TRIM * 0.34);
    });
  }

  playEventWarning(): void {
    this.dispatch('events', (ctx, dest, now) => {
      // Restrained double pulse (A4)
      this.playTone(ctx, dest, now, {
        type: 'triangle',
        freqStart: 440.0,
        attack: 0.006,
        duration: 0.1,
        gain: EVENTS_GAIN_TRIM * 0.34,
        filterFreq: 1100,
        filterType: 'lowpass',
      });
      this.playTone(ctx, dest, now + 0.12, {
        type: 'triangle',
        freqStart: 440.0,
        attack: 0.006,
        duration: 0.12,
        gain: EVENTS_GAIN_TRIM * 0.34,
        filterFreq: 1100,
        filterType: 'lowpass',
      });
    });
  }

  playTenSeconds(): void {
    this.dispatch('events', (ctx, dest, now) => {
      // Crisp wooden clock-tick
      this.createNoiseBurst(ctx, dest, now, {
        freq: 2200,
        q: 4.5,
        duration: 0.014,
        gain: EVENTS_GAIN_TRIM * 0.5,
        type: 'bandpass',
      });
      this.playTone(ctx, dest, now, {
        type: 'sine',
        freqStart: 920,
        freqEnd: 680,
        attack: 0.001,
        duration: 0.032,
        gain: EVENTS_GAIN_TRIM * 0.28,
      });
    });
  }

  playNotify(): void {
    this.dispatch('events', (ctx, dest, now) => {
      this.playTone(ctx, dest, now, {
        type: 'sine',
        freqStart: 740.0,
        attack: 0.004,
        duration: 0.16,
        gain: EVENTS_GAIN_TRIM * 0.34,
      });
    });
  }

  playNotification(): void {
    this.dispatch('events', (ctx, dest, now) => {
      this.playTone(ctx, dest, now, {
        type: 'sine',
        freqStart: 659.25,
        attack: 0.004,
        duration: 0.12,
        gain: EVENTS_GAIN_TRIM * 0.3,
      });
      this.playTone(ctx, dest, now + 0.068, {
        type: 'sine',
        freqStart: 880.0,
        attack: 0.004,
        duration: 0.18,
        gain: EVENTS_GAIN_TRIM * 0.34,
      });
    });
  }

  playDecline(): void {
    this.dispatch('events', (ctx, dest, now) => {
      this.playTone(ctx, dest, now, {
        type: 'triangle',
        freqStart: 360,
        freqEnd: 255,
        attack: 0.004,
        duration: 0.11,
        gain: EVENTS_GAIN_TRIM * 0.32,
        filterFreq: 800,
        filterType: 'lowpass',
      });
    });
  }

  playDrawOffer(): void {
    this.dispatch('events', (ctx, dest, now) => {
      // Gentle questioning rising fifth (A4 -> E5)
      this.playTone(ctx, dest, now, {
        type: 'sine',
        freqStart: 440.0,
        attack: 0.006,
        duration: 0.14,
        gain: EVENTS_GAIN_TRIM * 0.3,
      });
      this.playTone(ctx, dest, now + 0.085, {
        type: 'sine',
        freqStart: 659.25,
        attack: 0.006,
        duration: 0.2,
        gain: EVENTS_GAIN_TRIM * 0.32,
      });
    });
  }

  playScatter(): void {
    this.dispatch('events', (ctx, dest, now) => {
      // Light airy soft wooden flurry cascading gently
      const freqs = [2200, 1850, 1520, 1280];
      freqs.forEach((f, i) => {
        this.createNoiseBurst(ctx, dest, now + i * 0.036, {
          freq: f,
          q: 3.0,
          duration: 0.02,
          gain: EVENTS_GAIN_TRIM * (0.28 - i * 0.04),
          type: 'bandpass',
        });
      });
    });
  }

  playShoutout(): void {
    this.dispatch('events', (ctx, dest, now) => {
      // Cheerful sparkling short chord (G5 + B5 -> D6)
      this.playMarimbaNote(ctx, dest, now, 783.99, 0.14, EVENTS_GAIN_TRIM * 0.26);
      this.playMarimbaNote(ctx, dest, now + 0.032, 987.77, 0.16, EVENTS_GAIN_TRIM * 0.28);
      this.playMarimbaNote(ctx, dest, now + 0.072, 1174.66, 0.26, EVENTS_GAIN_TRIM * 0.32);
    });
  }

  /** Play a representative sample sound for a given mixer category */
  previewCategory(category: SoundCategory): void {
    this.hasUserGesture = true;
    this.unlockContextNow();
    if (category === 'moves') {
      this.playMove();
    } else if (category === 'puzzles') {
      this.playPuzzleCompleteChord(1);
    } else {
      this.playAchievement();
    }
  }
}

export const soundEngine = new SoundEngine();
