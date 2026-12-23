import { VolumeSettings } from '../types/chess';

export type SoundCategory = 'moves' | 'puzzles' | 'events';

const SOUND_FILES = {
  moveSelf: '/assets/aistudio/move-self_935c69a3.mp3',
  moveOpponent: '/assets/aistudio/move-opponent_2efcd08c.mp3',
  capture: '/assets/aistudio/capture_a643e9f6.mp3',
  check: '/assets/aistudio/move-check_0feead08.mp3',
  castle: '/assets/aistudio/castle_c98d6290.mp3',
  promote: '/assets/aistudio/promote_1e064806.mp3',
  premove: '/assets/aistudio/premove_1edc8968.mp3',
  illegal: '/assets/aistudio/illegal_d344fd3a.mp3',
  correct: '/assets/aistudio/correct_22c6f9f9.mp3',
  puzzleCorrect: '/assets/aistudio/puzzle-correct_70a61eae.mp3',
  puzzleCorrect2: '/assets/aistudio/puzzle-correct-2_d00122c0.mp3',
  puzzleWrong: '/assets/aistudio/puzzle-wrong_3fe88bd4.mp3',
  incorrect: '/assets/aistudio/incorrect_667cea0d.mp3',
  lessonPass: '/assets/aistudio/lesson-pass_886ba1bf.mp3',
  lessonFail: '/assets/aistudio/lesson-fail_c214f01c.mp3',
  achievement: '/assets/aistudio/achievement_823458df.mp3',
  gameStart: '/assets/aistudio/game-start_d2ee0cdf.mp3',
  gameEnd: '/assets/aistudio/game-end_46aab75c.mp3',
  gameWin: '/assets/aistudio/game-win_ff1a429c.mp3',
  gameWinLong: '/assets/aistudio/game-win-long_8263fd48.mp3',
  gameLose: '/assets/aistudio/game-lose_902596c1.mp3',
  gameLoseLong: '/assets/aistudio/game-lose-long_6d6e8bd7.mp3',
  gameDraw: '/assets/aistudio/game-draw_5b315c14.mp3',
  eventStart: '/assets/aistudio/event-start_9c7d2eb4.mp3',
  eventEnd: '/assets/aistudio/event-end_bd789fff.mp3',
  eventWarning: '/assets/aistudio/event-warning_e046c733.mp3',
  tenSeconds: '/assets/aistudio/tenseconds_59aae875.mp3',
  notify: '/assets/aistudio/notify_2e512d5d.mp3',
  notification: '/assets/aistudio/notification_e915ed58.mp3',
  decline: '/assets/aistudio/decline_e52c41c2.mp3',
  drawOffer: '/assets/aistudio/drawoffer_86fe44a2.mp3',
  scatter: '/assets/aistudio/scatter_70d52255.mp3',
  shoutout: '/assets/aistudio/shoutout_bdffdf24.mp3',
} as const;

type SoundKey = keyof typeof SOUND_FILES;

export const DEFAULT_VOLUME_SETTINGS: VolumeSettings = {
  muted: false,
  master: 0.85,
  moves: 0.9,
  puzzles: 0.85,
  events: 0.8,
};

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.max(0, Math.min(1, v));
}

/**
 * Sample-based audio engine backed by the user's attached MP3 sound pack.
 * Supports independent per-category volume mixing and overlapping playback.
 */
class SoundEngine {
  private settings: VolumeSettings = { ...DEFAULT_VOLUME_SETTINGS };
  private cache = new Map<SoundKey, HTMLAudioElement>();
  private preloaded = false;
  private solveToggle = false;

  setVolumeSettings(next: VolumeSettings): void {
    this.settings = {
      muted: Boolean(next.muted),
      master: clamp01(next.master),
      moves: clamp01(next.moves),
      puzzles: clamp01(next.puzzles),
      events: clamp01(next.events),
    };
  }

  getVolumeSettings(): VolumeSettings {
    return { ...this.settings };
  }

  setMuted(muted: boolean): void {
    this.settings.muted = muted;
  }

  /** Lazily preload commonly used sounds into browser cache for instant move feedback */
  preload(): void {
    if (this.preloaded || typeof Audio === 'undefined') return;
    this.preloaded = true;
    const priorityKeys: SoundKey[] = [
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
    for (const key of priorityKeys) {
      this.getAudio(key);
    }
  }

  private getAudio(key: SoundKey): HTMLAudioElement | null {
    if (typeof Audio === 'undefined') return null;
    let base = this.cache.get(key);
    if (!base) {
      try {
        base = new Audio(SOUND_FILES[key]);
        base.preload = 'auto';
        this.cache.set(key, base);
      } catch {
        return null;
      }
    }
    return base;
  }

  private play(key: SoundKey, category: SoundCategory, gainTrim = 1): void {
    if (typeof window === 'undefined' || this.settings.muted) return;
    const volume = clamp01(this.settings.master * this.settings[category] * gainTrim);
    if (volume <= 0.005) return;

    this.preload();
    const base = this.getAudio(key);
    if (!base) return;

    try {
      const node = base.cloneNode(true) as HTMLAudioElement;
      node.volume = volume;
      const playPromise = node.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          // Ignore autoplay restriction errors before user gesture
        });
      }
    } catch {
      // Fail silently if playback is blocked
    }
  }

  // ---- Move category ----
  playMove(): void {
    this.play('moveSelf', 'moves');
  }

  playMoveOpponent(): void {
    this.play('moveOpponent', 'moves');
  }

  playCapture(): void {
    this.play('capture', 'moves');
  }

  playCheck(): void {
    this.play('check', 'moves');
  }

  playCastle(): void {
    this.play('castle', 'moves');
  }

  playPromote(): void {
    this.play('promote', 'moves');
  }

  playPremove(): void {
    this.play('premove', 'moves');
  }

  playIllegal(): void {
    this.play('illegal', 'moves');
  }

  // ---- Puzzle category ----
  playCorrect(): void {
    this.play('correct', 'puzzles');
  }

  playSuccess(): void {
    this.solveToggle = !this.solveToggle;
    this.play(this.solveToggle ? 'puzzleCorrect' : 'puzzleCorrect2', 'puzzles');
  }

  playWrong(): void {
    this.play('puzzleWrong', 'puzzles');
  }

  playIncorrect(): void {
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
    this.play('achievement', 'events');
  }

  playGameStart(): void {
    this.play('gameStart', 'events');
  }

  playGameEnd(): void {
    this.play('gameEnd', 'events');
  }

  playGameWin(): void {
    this.play('gameWin', 'events');
  }

  playGameLose(): void {
    this.play('gameLose', 'events');
  }

  playGameDraw(): void {
    this.play('gameDraw', 'events');
  }

  playEventStart(): void {
    this.play('eventStart', 'events');
  }

  playEventEnd(): void {
    this.play('eventEnd', 'events');
  }

  playEventWarning(): void {
    this.play('eventWarning', 'events');
  }

  playTenSeconds(): void {
    this.play('tenSeconds', 'events');
  }

  playNotify(): void {
    this.play('notify', 'events');
  }

  playNotification(): void {
    this.play('notification', 'events');
  }

  playDecline(): void {
    this.play('decline', 'events');
  }

  playDrawOffer(): void {
    this.play('drawOffer', 'events');
  }

  playScatter(): void {
    this.play('scatter', 'events');
  }

  playShoutout(): void {
    this.play('shoutout', 'events');
  }

  /** Play a representative sample sound for a given mixer category */
  previewCategory(category: SoundCategory): void {
    if (category === 'moves') this.play('moveSelf', 'moves');
    else if (category === 'puzzles') this.play('puzzleCorrect', 'puzzles');
    else this.play('achievement', 'events');
  }
}

export const soundEngine = new SoundEngine();
