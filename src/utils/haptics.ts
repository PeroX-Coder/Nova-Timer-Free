import { playTactileTick } from './audio';

export type HapticPattern = 'tap' | 'start' | 'pause' | 'interval' | 'complete' | 'adjust';

const VIBRATION_PATTERNS: Record<HapticPattern, number | number[]> = {
  tap: 12,
  adjust: 16,
  start: [18, 30, 24],
  pause: [14, 25, 14],
  interval: [45, 50, 45],
  complete: [90, 60, 90, 60, 140],
};

export function supportsNativeVibration(): boolean {
  try {
    return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
  } catch {
    return false;
  }
}

export function triggerHaptic(
  pattern: HapticPattern,
  enabled: boolean,
  audioFallbackEnabled: boolean
): void {
  if (!enabled) return;

  if (supportsNativeVibration()) {
    try {
      navigator.vibrate(VIBRATION_PATTERNS[pattern]);
    } catch {
      // Ignore browser vibration permission restrictions
    }
  }

  if (
    audioFallbackEnabled &&
    (pattern === 'tap' || pattern === 'adjust' || pattern === 'start' || pattern === 'pause')
  ) {
    try {
      playTactileTick(pattern === 'start' ? 0.35 : 0.22);
    } catch {
      // Ignore audio tick errors
    }
  }
}
