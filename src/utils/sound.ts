import { VolumeSettings } from '../types/chess';
import { triggerHaptic } from './haptics';

export type SoundCategory = 'moves' | 'puzzles' | 'events';

const BASE_URL = import.meta.env?.BASE_URL ?? '/';

function assetUrl(relativePath: string): string {
  const base = BASE_URL.endsWith('/') ? BASE_URL : `${BASE_URL}/`;
  return `${base}${relativePath.replace(/^\/+/, '')}`;
}

const SOUND_FILES = {
  moveSelf: assetUrl('assets/sounds/move-self.mp3'),
  moveOpponent: assetUrl('assets/sounds/move-opponent.mp3'),
  capture: assetUrl('assets/sounds/capture.mp3'),
  check: assetUrl('assets/sounds/move-check.mp3'),
  castle: assetUrl('assets/sounds/castle.mp3'),
  promote: assetUrl('assets/sounds/promote.mp3'),
  premove: assetUrl('assets/sounds/premove.mp3'),
  illegal: assetUrl('assets/sounds/illegal.mp3'),
  puzzleCorrect: assetUrl('assets/sounds/puzzle-correct.mp3'),
  puzzleCorrect2: assetUrl('assets/sounds/puzzle-correct-2.mp3'),
  puzzleWrong: assetUrl('assets/sounds/puzzle-wrong.mp3'),
  incorrect: assetUrl('assets/sounds/incorrect.mp3'),
  lessonFail: assetUrl('assets/sounds/lesson-fail.mp3'),
  achievement: assetUrl('assets/sounds/achievement.mp3'),
  gameStart: assetUrl('assets/sounds/game-start.mp3'),
  gameWin: assetUrl('assets/sounds/game-win.mp3'),
  gameWinLong: assetUrl('assets/sounds/game-win-long.mp3'),
  gameLoseLong: assetUrl('assets/sounds/game-lose-long.mp3'),
  eventStart: assetUrl('assets/sounds/event-start.mp3'),
  eventEnd: assetUrl('assets/sounds/event-end.mp3'),
  eventWarning: assetUrl('assets/sounds/event-warning.mp3'),
  tenSeconds: assetUrl('assets/sounds/tenseconds.mp3'),
  notify: assetUrl('assets/sounds/notify.mp3'),
  notification: assetUrl('assets/sounds/notification.mp3'),
  decline: assetUrl('assets/sounds/decline.mp3'),
  drawOffer: assetUrl('assets/sounds/drawoffer.mp3'),
  scatter: assetUrl('assets/sounds/scatter.mp3'),
  shoutout: assetUrl('assets/sounds/shoutout.mp3'),
} as const;

type SoundKey = keyof typeof SOUND_FILES;

export const DEFAULT_VOLUME_SETTINGS: VolumeSettings = {
  muted: false,
  master: 0.85,
  moves: 0.9,
  puzzles: 0.85,
  events: 0.45,
};

const PRIORITY_KEYS: SoundKey[] = [
  'moveSelf',
  'moveOpponent',
  'capture',
  'check',
  'castle',
  'promote',
  'puzzleCorrect',
  'puzzleCorrect2',
  'puzzleWrong',
];

const PUZZLE_COMPLETE_GAIN = 0.45;
const PUZZLE_COMPLETE_MAX_DURATION_SEC = 0.26;
const PUZZLE_COMPLETE_FADE_SEC = 0.04;
const LESSON_SOUND_GAIN = 0.36;
const LESSON_FAIL_MAX_DURATION_SEC = 0.32;
const EVENTS_GAIN_TRIM = 0.55;

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.max(0, Math.min(1, v));
}

function decodeAudioBuffer(ctx: AudioContext, data: ArrayBuffer): Promise<AudioBuffer> {
  return new Promise((resolve, reject) => {
    try {
      const copy = data.slice(0);
      const maybePromise = ctx.decodeAudioData(
        copy,
        (decoded) => resolve(decoded),
        (err) => reject(err ?? new Error('decodeAudioData failed'))
      );
      if (maybePromise && typeof maybePromise.then === 'function') {
        maybePromise.then(resolve, reject);
      }
    } catch (err) {
      reject(err);
    }
  });
}

/**
 * Low-latency Web Audio API sound engine routed through three category GainNodes
 * (moves, puzzles, events) into a master GainNode, with automatic iOS gesture
 * unlocking and HTMLAudioElement fallback if Web Audio decode or context resume fails.
 */
class SoundEngine {
  private settings: VolumeSettings = { ...DEFAULT_VOLUME_SETTINGS };
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private categoryGains: Record<SoundCategory, GainNode> | null = null;
  private bufferCache = new Map<SoundKey, AudioBuffer>();
  private loadingPromises = new Map<SoundKey, Promise<AudioBuffer | null>>();
  private failedLoadAt = new Map<SoundKey, number>();
  private htmlAudioPool = new Map<SoundKey, HTMLAudioElement[]>();
  private preloaded = false;
  private solveToggle = false;
  private unlockListenersBound = false;
  private hasUserGesture = false;

  private static readonly HTML_AUDIO_POOL_SIZE = 3;
  private static readonly FAILED_LOAD_COOLDOWN_MS = 30_000;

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

      const masterVal = this.settings.muted ? 0 : this.settings.master;
      master.gain.value = masterVal;
      moves.gain.value = this.settings.moves;
      puzzles.gain.value = this.settings.puzzles;
      events.gain.value = this.settings.events;

      moves.connect(master);
      puzzles.connect(master);
      events.connect(master);
      master.connect(ctx.destination);

      this.ctx = ctx;
      this.masterGain = master;
      this.categoryGains = { moves, puzzles, events };
      return ctx;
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
  }

  getVolumeSettings(): VolumeSettings {
    return { ...this.settings };
  }

  /** Lazily preload & decode core move and puzzle audio buffers */
  preload(): void {
    if (this.preloaded || typeof window === 'undefined') return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.preloaded = true;
    for (const key of PRIORITY_KEYS) {
      void this.loadBuffer(key);
    }
  }

  private loadBuffer(key: SoundKey): Promise<AudioBuffer | null> {
    const cached = this.bufferCache.get(key);
    if (cached) return Promise.resolve(cached);

    const lastFailed = this.failedLoadAt.get(key);
    if (lastFailed !== undefined && Date.now() - lastFailed < SoundEngine.FAILED_LOAD_COOLDOWN_MS) {
      return Promise.resolve(null);
    }

    const pending = this.loadingPromises.get(key);
    if (pending) return pending;

    const ctx = this.ensureContext();
    if (!ctx || typeof fetch === 'undefined') return Promise.resolve(null);

    const promise = fetch(SOUND_FILES[key], { credentials: 'same-origin' })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.arrayBuffer();
      })
      .then((arr) => decodeAudioBuffer(ctx, arr))
      .then((decoded) => {
        this.bufferCache.set(key, decoded);
        this.failedLoadAt.delete(key);
        this.loadingPromises.delete(key);
        return decoded;
      })
      .catch(() => {
        this.failedLoadAt.set(key, Date.now());
        this.loadingPromises.delete(key);
        return null;
      });

    this.loadingPromises.set(key, promise);
    return promise;
  }

  private playHtmlAudioFallback(key: SoundKey, category: SoundCategory, gainTrim = 1): void {
    if (typeof window === 'undefined' || typeof Audio === 'undefined' || this.settings.muted) {
      return;
    }
    const vol = clamp01(this.settings.master * this.settings[category] * gainTrim);
    if (vol <= 0.005) return;

    try {
      let pool = this.htmlAudioPool.get(key);
      if (!pool) {
        pool = [];
        this.htmlAudioPool.set(key, pool);
      }
      let instance = pool.find((el) => el.paused || el.ended);
      if (!instance) {
        if (pool.length < SoundEngine.HTML_AUDIO_POOL_SIZE) {
          instance = new Audio(SOUND_FILES[key]);
          instance.preload = 'auto';
          pool.push(instance);
        } else {
          instance = pool[0];
          instance.currentTime = 0;
        }
      } else {
        instance.currentTime = 0;
      }
      instance.volume = vol;
      instance.play().catch(() => {
        // Ignore browser autoplay rejection before user gesture
      });
    } catch {
      // Ignore HTMLAudioElement errors
    }
  }

  private startBufferNode(
    ctx: AudioContext,
    buffer: AudioBuffer,
    category: SoundCategory,
    gainTrim: number,
    maxDurationSec?: number
  ): boolean {
    if (!this.categoryGains || this.settings.muted) return false;
    try {
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      const shouldTrimDuration =
        typeof maxDurationSec === 'number' &&
        maxDurationSec > 0.05 &&
        buffer.duration > maxDurationSec;
      let trimNode: GainNode | null = null;
      if (Math.abs(gainTrim - 1) > 0.005 || shouldTrimDuration) {
        trimNode = ctx.createGain();
        const baseGain = clamp01(gainTrim);
        trimNode.gain.value = baseGain;
        if (shouldTrimDuration) {
          const now = ctx.currentTime;
          const fadeStart = Math.max(now, now + maxDurationSec - PUZZLE_COMPLETE_FADE_SEC);
          trimNode.gain.setValueAtTime(baseGain, fadeStart);
          trimNode.gain.linearRampToValueAtTime(0.0001, now + maxDurationSec);
        }
        source.connect(trimNode);
        trimNode.connect(this.categoryGains[category]);
      } else {
        source.connect(this.categoryGains[category]);
      }
      source.onended = () => {
        try {
          source.disconnect();
        } catch {
          // Ignore disconnect errors
        }
        if (trimNode) {
          try {
            trimNode.disconnect();
          } catch {
            // Ignore disconnect errors
          }
        }
      };
      source.start(0);
      if (shouldTrimDuration) {
        source.stop(ctx.currentTime + maxDurationSec + 0.01);
      }
      return true;
    } catch {
      return false;
    }
  }

  private playBuffer(
    key: SoundKey,
    buffer: AudioBuffer,
    category: SoundCategory,
    gainTrim = 1,
    maxDurationSec?: number
  ): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.categoryGains || this.settings.muted) return;

    if (ctx.state === 'running') {
      if (!this.startBufferNode(ctx, buffer, category, gainTrim, maxDurationSec)) {
        this.playHtmlAudioFallback(key, category, gainTrim);
      }
      return;
    }

    // Context is suspended or interrupted: resume first, then start buffer (or fallback)
    ctx
      .resume()
      .then(() => {
        if (ctx.state === 'running') {
          this.applyGains();
          if (!this.startBufferNode(ctx, buffer, category, gainTrim, maxDurationSec)) {
            this.playHtmlAudioFallback(key, category, gainTrim);
          }
        } else {
          this.playHtmlAudioFallback(key, category, gainTrim);
        }
      })
      .catch(() => {
        this.playHtmlAudioFallback(key, category, gainTrim);
      });
  }

  private play(
    key: SoundKey,
    category: SoundCategory,
    gainTrim = 1,
    maxDurationSec?: number
  ): void {
    if (typeof window === 'undefined' || this.settings.muted) return;
    if (this.settings.master <= 0.005 || this.settings[category] <= 0.005) return;

    // Avoid creating a permanently suspended AudioContext before the user has interacted
    if (!this.hasUserGesture && !this.ctx) {
      return;
    }

    this.configureAudioSession();
    const ctx = this.ensureContext();
    if (!ctx) {
      this.playHtmlAudioFallback(key, category, gainTrim);
      return;
    }

    this.preload();

    const cached = this.bufferCache.get(key);
    if (cached) {
      this.playBuffer(key, cached, category, gainTrim, maxDurationSec);
      return;
    }

    void this.loadBuffer(key).then((decoded) => {
      if (decoded) {
        this.playBuffer(key, decoded, category, gainTrim, maxDurationSec);
      } else {
        this.playHtmlAudioFallback(key, category, gainTrim);
      }
    });
  }

  private scheduleTone(
    ctx: AudioContext,
    dest: AudioNode,
    opts: {
      type: OscillatorType;
      freq: number;
      startTime: number;
      attackSec: number;
      durationSec: number;
      peakGain: number;
      filterFreq?: number;
      filterQ?: number;
    }
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    let filter: BiquadFilterNode | null = null;

    osc.type = opts.type;
    osc.frequency.setValueAtTime(opts.freq, opts.startTime);

    const endTime = opts.startTime + Math.max(opts.attackSec + 0.02, opts.durationSec);
    const peakTime = opts.startTime + Math.max(0.003, opts.attackSec);
    const peak = Math.max(0.0002, clamp01(opts.peakGain));

    gain.gain.setValueAtTime(0.0001, opts.startTime);
    gain.gain.linearRampToValueAtTime(peak, peakTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, endTime);
    gain.gain.linearRampToValueAtTime(0, endTime + 0.008);

    if (opts.filterFreq && opts.filterFreq > 0) {
      filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(opts.filterFreq, opts.startTime);
      filter.Q.setValueAtTime(opts.filterQ ?? 0.7, opts.startTime);
      osc.connect(filter);
      filter.connect(gain);
    } else {
      osc.connect(gain);
    }
    gain.connect(dest);

    osc.onended = () => {
      try {
        osc.disconnect();
      } catch {
        // Ignore disconnect errors
      }
      if (filter) {
        try {
          filter.disconnect();
        } catch {
          // Ignore disconnect errors
        }
      }
      try {
        gain.disconnect();
      } catch {
        // Ignore disconnect errors
      }
    };

    osc.start(opts.startTime);
    osc.stop(endTime + 0.015);
  }

  private playSynth(
    category: SoundCategory,
    build: (ctx: AudioContext, dest: AudioNode, now: number) => void
  ): void {
    if (typeof window === 'undefined' || this.settings.muted) return;
    if (this.settings.master <= 0.005 || this.settings[category] <= 0.005) return;
    if (!this.hasUserGesture && !this.ctx) return;

    this.configureAudioSession();
    const ctx = this.ensureContext();
    if (!ctx || !this.categoryGains) return;

    const dest = this.categoryGains[category];
    const run = () => {
      try {
        this.applyGains();
        const now = ctx.currentTime + 0.004;
        build(ctx, dest, now);
      } catch {
        // Ignore Web Audio scheduling errors
      }
    };

    if (ctx.state === 'running') {
      run();
      return;
    }

    ctx
      .resume()
      .then(() => {
        if (ctx.state === 'running') {
          run();
        }
      })
      .catch(() => {
        // Ignore resume errors
      });
  }

  private playCorrectTone(): void {
    this.playSynth('puzzles', (ctx, dest, now) => {
      // Crisp two-note ascending wood/marimba chime (E5 -> A5, smooth decay ~0.34s)
      this.scheduleTone(ctx, dest, {
        type: 'sine',
        freq: 659.25,
        startTime: now,
        attackSec: 0.006,
        durationSec: 0.2,
        peakGain: 0.22,
      });
      this.scheduleTone(ctx, dest, {
        type: 'triangle',
        freq: 659.25,
        startTime: now,
        attackSec: 0.005,
        durationSec: 0.11,
        peakGain: 0.1,
        filterFreq: 2000,
      });

      this.scheduleTone(ctx, dest, {
        type: 'sine',
        freq: 880.0,
        startTime: now + 0.075,
        attackSec: 0.006,
        durationSec: 0.265,
        peakGain: 0.26,
      });
      this.scheduleTone(ctx, dest, {
        type: 'triangle',
        freq: 880.0,
        startTime: now + 0.075,
        attackSec: 0.005,
        durationSec: 0.145,
        peakGain: 0.11,
        filterFreq: 2400,
      });
    });
  }

  // ---- Move category ----
  playMove(): void {
    triggerHaptic('move');
    this.play('moveSelf', 'moves');
  }

  playMoveOpponent(): void {
    triggerHaptic('move');
    this.play('moveOpponent', 'moves');
  }

  playCapture(): void {
    triggerHaptic('capture');
    this.play('capture', 'moves');
  }

  playCheck(): void {
    triggerHaptic('check');
    this.play('check', 'moves');
  }

  playCastle(): void {
    triggerHaptic('move');
    this.play('castle', 'moves');
  }

  playPromote(): void {
    triggerHaptic('capture');
    this.play('promote', 'moves');
  }

  playPremove(): void {
    this.play('premove', 'moves');
  }

  playIllegal(): void {
    triggerHaptic('wrong');
    this.play('illegal', 'moves');
  }

  // ---- Puzzle category ----
  playCorrect(): void {
    triggerHaptic('move');
    this.playCorrectTone();
  }

  playSuccess(): void {
    triggerHaptic('success');
    this.solveToggle = !this.solveToggle;
    this.play(
      this.solveToggle ? 'puzzleCorrect' : 'puzzleCorrect2',
      'puzzles',
      PUZZLE_COMPLETE_GAIN,
      PUZZLE_COMPLETE_MAX_DURATION_SEC
    );
  }

  playWrong(): void {
    triggerHaptic('wrong');
    this.play('puzzleWrong', 'puzzles');
  }

  playIncorrect(): void {
    triggerHaptic('wrong');
    this.play('incorrect', 'puzzles');
  }

  playLessonPass(): void {
    this.playSynth('puzzles', (ctx, dest, now) => {
      // Gentle, quieter 3-note major arpeggio (C5 -> E5 -> G5, natural decay ~0.75s, peak ~0.19-0.22)
      const notes = [
        { freq: 523.25, offset: 0.0, dur: 0.5, sineGain: 0.14, triGain: 0.05, cutoff: 1500 },
        { freq: 659.25, offset: 0.11, dur: 0.51, sineGain: 0.14, triGain: 0.05, cutoff: 1650 },
        { freq: 783.99, offset: 0.22, dur: 0.53, sineGain: 0.16, triGain: 0.06, cutoff: 1800 },
      ];
      for (const n of notes) {
        this.scheduleTone(ctx, dest, {
          type: 'sine',
          freq: n.freq,
          startTime: now + n.offset,
          attackSec: 0.012,
          durationSec: n.dur,
          peakGain: n.sineGain,
        });
        this.scheduleTone(ctx, dest, {
          type: 'triangle',
          freq: n.freq,
          startTime: now + n.offset,
          attackSec: 0.01,
          durationSec: n.dur * 0.58,
          peakGain: n.triGain,
          filterFreq: n.cutoff,
        });
      }
    });
  }

  playLessonFail(): void {
    this.play('lessonFail', 'puzzles', LESSON_SOUND_GAIN, LESSON_FAIL_MAX_DURATION_SEC);
  }

  // ---- Events & Alerts category ----
  playAchievement(): void {
    this.play('achievement', 'events', EVENTS_GAIN_TRIM);
  }

  playGameStart(): void {
    this.play('gameStart', 'events', EVENTS_GAIN_TRIM);
  }

  playGameEnd(): void {
    triggerHaptic('end');
    this.playSynth('events', (ctx, dest, now) => {
      // Muted soft neutral wooden ping (~0.28s)
      this.scheduleTone(ctx, dest, {
        type: 'sine',
        freq: 392.0,
        startTime: now,
        attackSec: 0.006,
        durationSec: 0.28,
        peakGain: 0.2,
      });
      this.scheduleTone(ctx, dest, {
        type: 'triangle',
        freq: 392.0,
        startTime: now,
        attackSec: 0.005,
        durationSec: 0.14,
        peakGain: 0.09,
        filterFreq: 950,
      });
      this.scheduleTone(ctx, dest, {
        type: 'sine',
        freq: 196.0,
        startTime: now,
        attackSec: 0.004,
        durationSec: 0.085,
        peakGain: 0.06,
      });
    });
  }

  playGameWin(): void {
    triggerHaptic('success');
    this.play('gameWin', 'events', EVENTS_GAIN_TRIM);
  }

  playGameLose(): void {
    triggerHaptic('wrong');
    this.playSynth('events', (ctx, dest, now) => {
      // Warm descending minor third (G4 -> E4, gentle fade ~0.55s)
      this.scheduleTone(ctx, dest, {
        type: 'sine',
        freq: 392.0,
        startTime: now,
        attackSec: 0.014,
        durationSec: 0.28,
        peakGain: 0.22,
      });
      this.scheduleTone(ctx, dest, {
        type: 'triangle',
        freq: 392.0,
        startTime: now,
        attackSec: 0.014,
        durationSec: 0.23,
        peakGain: 0.09,
        filterFreq: 950,
      });

      this.scheduleTone(ctx, dest, {
        type: 'sine',
        freq: 329.63,
        startTime: now + 0.16,
        attackSec: 0.018,
        durationSec: 0.39,
        peakGain: 0.21,
      });
      this.scheduleTone(ctx, dest, {
        type: 'triangle',
        freq: 329.63,
        startTime: now + 0.16,
        attackSec: 0.018,
        durationSec: 0.32,
        peakGain: 0.08,
        filterFreq: 820,
      });
    });
  }

  playGameDraw(): void {
    triggerHaptic('end');
    this.playSynth('events', (ctx, dest, now) => {
      // Calm, balanced soft fifth dyad (D4 + A4, gentle warm fade ~0.55s)
      this.scheduleTone(ctx, dest, {
        type: 'sine',
        freq: 293.66,
        startTime: now,
        attackSec: 0.022,
        durationSec: 0.55,
        peakGain: 0.17,
      });
      this.scheduleTone(ctx, dest, {
        type: 'triangle',
        freq: 293.66,
        startTime: now,
        attackSec: 0.022,
        durationSec: 0.44,
        peakGain: 0.05,
        filterFreq: 900,
      });

      this.scheduleTone(ctx, dest, {
        type: 'sine',
        freq: 440.0,
        startTime: now,
        attackSec: 0.026,
        durationSec: 0.55,
        peakGain: 0.14,
      });
      this.scheduleTone(ctx, dest, {
        type: 'triangle',
        freq: 440.0,
        startTime: now,
        attackSec: 0.026,
        durationSec: 0.42,
        peakGain: 0.04,
        filterFreq: 1100,
      });
    });
  }

  playEventStart(): void {
    this.play('eventStart', 'events', EVENTS_GAIN_TRIM);
  }

  playEventEnd(): void {
    this.play('eventEnd', 'events', EVENTS_GAIN_TRIM);
  }

  playEventWarning(): void {
    this.play('eventWarning', 'events', EVENTS_GAIN_TRIM);
  }

  playTenSeconds(): void {
    this.play('tenSeconds', 'events', EVENTS_GAIN_TRIM);
  }

  playNotify(): void {
    this.play('notify', 'events', EVENTS_GAIN_TRIM);
  }

  playNotification(): void {
    this.play('notification', 'events', EVENTS_GAIN_TRIM);
  }

  playDecline(): void {
    this.play('decline', 'events', EVENTS_GAIN_TRIM);
  }

  playDrawOffer(): void {
    this.play('drawOffer', 'events', EVENTS_GAIN_TRIM);
  }

  playScatter(): void {
    this.play('scatter', 'events', EVENTS_GAIN_TRIM);
  }

  playShoutout(): void {
    this.play('shoutout', 'events', EVENTS_GAIN_TRIM);
  }

  /** Play a representative sample sound for a given mixer category */
  previewCategory(category: SoundCategory): void {
    this.hasUserGesture = true;
    this.unlockContextNow();
    if (category === 'moves') this.play('moveSelf', 'moves');
    else if (category === 'puzzles') this.playCorrectTone();
    else this.play('achievement', 'events', EVENTS_GAIN_TRIM);
  }
}

export const soundEngine = new SoundEngine();
