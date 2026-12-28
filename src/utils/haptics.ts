const HAPTICS_KEY = 'tactica_haptics_enabled';

type HapticPattern = 'move' | 'capture' | 'check' | 'wrong' | 'success' | 'end';

const PATTERNS: Record<HapticPattern, number | number[]> = {
  move: 8,
  capture: 16,
  check: [16, 36, 20],
  wrong: [28, 32, 28],
  success: [14, 40, 26],
  end: 20,
};

let hapticsEnabled = true;
let muted = false;

export function loadHapticsEnabled(): boolean {
  try {
    const raw = localStorage.getItem(HAPTICS_KEY);
    if (raw === 'false') return false;
    return true;
  } catch {
    return true;
  }
}

export function saveHapticsEnabled(enabled: boolean): void {
  hapticsEnabled = enabled;
  try {
    localStorage.setItem(HAPTICS_KEY, enabled ? 'true' : 'false');
  } catch {
    // Ignore storage quota errors
  }
}

export function syncHapticsState(enabled: boolean, isMuted: boolean): void {
  hapticsEnabled = enabled;
  muted = isMuted;
}

export function isHapticsSupported(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
}

export function triggerHaptic(pattern: HapticPattern): void {
  if (!hapticsEnabled || muted) return;
  if (!isHapticsSupported()) return;
  try {
    navigator.vibrate(PATTERNS[pattern]);
  } catch {
    // Ignore vibration blocked errors
  }
}

// Initialize cached preference on load
if (typeof window !== 'undefined') {
  hapticsEnabled = loadHapticsEnabled();
}
