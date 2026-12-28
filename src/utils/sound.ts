import { VolumeSettings } from '../types/chess';
import { triggerHaptic } from './haptics';

export type SoundCategory = 'moves' | 'puzzles' | 'events';

const BASE_URL = import.meta.env?.BASE_URL ?? '/';

function assetUrl(relativePath: string): string {
  const base = BASE_URL.endsWith('/') ? BASE_URL : `${BASE_URL}/`;
  return `${base}${relativePath.replace(/^\/+/, '')}`;
}

const SOUND_FILES = {
  moveSelf: assetUrl('assets/aistudio/move-self_935c69a3.mp3'),
  moveOpponent: assetUrl('assets/aistudio/move-opponent_2efcd08c.mp3'),
  capture: assetUrl('assets/aistudio/capture_a643e9f6.mp3'),
  check: assetUrl('assets/aistudio/move-check_0feead08.mp3'),
  castle: assetUrl('assets/aistudio/castle_c98d6290.mp3'),
  promote: assetUrl('assets/aistudio/promote_1e064806.mp3'),
  premove: assetUrl('assets/aistudio/premove_1edc8968.mp3'),
  illegal: assetUrl('assets/aistudio/illegal_d344fd3a.mp3'),
  correct: assetUrl('assets/aistudio/correct_22c6f9f9.mp3'),
  puzzleCorrect: assetUrl('assets/aistudio/puzzle-correct_70a61eae.mp3'),
  puzzleCorrect2: assetUrl('assets/aistudio/puzzle-correct-2_d00122c0.mp3'),
  puzzleWrong: assetUrl('assets/aistudio/puzzle-wrong_3fe88bd4.mp3'),
  incorrect: assetUrl('assets/aistudio/incorrect_667cea0d.mp3'),
  lessonPass: assetUrl('assets/aistudio/lesson-pass_886ba1bf.mp3'),
  lessonFail: assetUrl('assets/aistudio/lesson-fail_c214f01c.mp3'),
  achievement: assetUrl('assets/aistudio/achievement_823458df.mp3'),
  gameStart: assetUrl('assets/aistudio/game-start_d2ee0cdf.mp3'),
  gameEnd: assetUrl('assets/aistudio/game-end_46aab75c.mp3'),
  gameWin: assetUrl('assets/aistudio/game-win_ff1a429c.mp3'),
  gameWinLong: assetUrl('assets/aistudio/game-win-long_8263fd48.mp3'),
  gameLose: assetUrl('assets/aistudio/game-lose_902596c1.mp3'),
  gameLoseLong: assetUrl('assets/aistudio/game-lose-long_6d6e8bd7.mp3'),
  gameDraw: assetUrl('assets/aistudio/game-draw_5b315c14.mp3'),
  eventStart: assetUrl('assets/aistudio/event-start_9c7d2eb4.mp3'),
  eventEnd: assetUrl('assets/aistudio/event-end_bd789fff.mp3'),
  eventWarning: assetUrl('assets/aistudio/event-warning_e046c733.mp3'),
  tenSeconds: assetUrl('assets/aistudio/tenseconds_59aae875.mp3'),
  notify: assetUrl('assets/aistudio/notify_2e512d5d.mp3'),
  notification: assetUrl('assets/aistudio/notification_e915ed58.mp3'),
  decline: assetUrl('assets/aistudio/decline_e52c41c2.mp3'),
  drawOffer: assetUrl('assets/aistudio/drawoffer_86fe44a2.mp3'),
  scatter: assetUrl('assets/aistudio/scatter_70d52255.mp3'),
  shoutout: assetUrl('assets/aistudio/shoutout_bdffdf24.mp3'),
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
  'correct',
  'puzzleCorrect',
  'puzzleCorrect2',
  'puzzleWrong',
];

const PUZZLE_COMPLETE_GAIN = 0.45;
const PUZZLE_COMPLETE_MAX_DURATION_SEC = 0.26;
const PUZZLE_COMPLETE_FADE_SEC = 0.04;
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
    this.play('correct', 'puzzles');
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
    this.play('lessonPass', 'puzzles');
  }

  playLessonFail(): void {
    this.play('lessonFail', 'puzzles');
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
    this.play('gameEnd', 'events', EVENTS_GAIN_TRIM);
  }

  playGameWin(): void {
    triggerHaptic('success');
    this.play('gameWin', 'events', EVENTS_GAIN_TRIM);
  }

  playGameLose(): void {
    triggerHaptic('wrong');
    this.play('gameLose', 'events', EVENTS_GAIN_TRIM);
  }

  playGameDraw(): void {
    triggerHaptic('end');
    this.play('gameDraw', 'events', EVENTS_GAIN_TRIM);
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
    else if (category === 'puzzles')
      this.play('puzzleCorrect', 'puzzles', PUZZLE_COMPLETE_GAIN, PUZZLE_COMPLETE_MAX_DURATION_SEC);
    else this.play('achievement', 'events', EVENTS_GAIN_TRIM);
  }
}

export const soundEngine = new SoundEngine();
