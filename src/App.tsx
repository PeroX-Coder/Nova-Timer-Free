import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  Sun,
  Moon,
  Volume2,
  VolumeX,
  Maximize2,
  Minimize2,
  BellRing,
  Bookmark,
  X,
  SlidersHorizontal,
} from 'lucide-react';
import type {
  AlertToast,
  IntervalConfig,
  SoundTone,
  TimerPreset,
  TimerStatus,
} from './types/timer';
import { formatDuration } from './utils/formatTime';
import {
  playAlertTone,
  startCompletionAlarm,
  stopCompletionAlarm,
  unlockAudio,
} from './utils/audio';
import { triggerHaptic } from './utils/haptics';
import { TimerDial } from './components/TimerDial';
import { TimeEditorModal } from './components/TimeEditorModal';
import { IntervalsPanel } from './components/IntervalsPanel';
import { PresetsPanel } from './components/PresetsPanel';

const STORAGE_KEYS = {
  THEME: 'arc-timer-theme',
  SOUND: 'arc-timer-sound',
  HAPTICS: 'arc-timer-haptics',
  TONE: 'arc-timer-tone',
  VOLUME: 'arc-timer-volume',
  PRESETS: 'arc-timer-presets',
  LAST_DURATION: 'arc-timer-last-duration',
  LAST_INTERVALS: 'arc-timer-last-intervals',
};

const DEFAULT_INTERVAL_CONFIG: IntervalConfig = {
  recurringEnabled: false,
  recurringSeconds: 60,
  halfwayEnabled: false,
  checkpoints: [],
  rounds: 1,
  restSeconds: 15,
};

const BUILTIN_PRESETS: TimerPreset[] = [
  {
    id: 'builtin-5m-1m',
    name: '5m · 1m Intervals',
    durationSeconds: 300,
    intervalConfig: {
      recurringEnabled: true,
      recurringSeconds: 60,
      halfwayEnabled: false,
      checkpoints: [],
      rounds: 1,
      restSeconds: 0,
    },
  },
  {
    id: 'builtin-hiit-4x',
    name: '4×45s · 15s Rest',
    durationSeconds: 45,
    intervalConfig: {
      recurringEnabled: false,
      recurringSeconds: 15,
      halfwayEnabled: false,
      checkpoints: [
        { id: 'b-10s', seconds: 10, mode: 'remaining', label: '10s left', enabled: true },
      ],
      rounds: 4,
      restSeconds: 15,
    },
  },
  {
    id: 'builtin-10m-half',
    name: '10m · Halfway Cue',
    durationSeconds: 600,
    intervalConfig: {
      recurringEnabled: false,
      recurringSeconds: 60,
      halfwayEnabled: true,
      checkpoints: [
        { id: 'b-1m', seconds: 60, mode: 'remaining', label: 'Final minute', enabled: true },
      ],
      rounds: 1,
      restSeconds: 0,
    },
  },
];

function safeLoadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export default function App() {
  // Theme state (defaults to dark mode)
  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_KEYS.THEME) !== 'light';
    } catch {
      return true;
    }
  });

  // Feedback preferences
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => {
    return safeLoadJson<boolean>(STORAGE_KEYS.SOUND, true);
  });
  const [hapticsEnabled, setHapticsEnabled] = useState<boolean>(() => {
    return safeLoadJson<boolean>(STORAGE_KEYS.HAPTICS, true);
  });
  const [soundTone, setSoundTone] = useState<SoundTone>(() => {
    return safeLoadJson<SoundTone>(STORAGE_KEYS.TONE, 'bell');
  });
  const [volume, setVolume] = useState<number>(() => {
    return safeLoadJson<number>(STORAGE_KEYS.VOLUME, 0.75);
  });

  // Timer configuration
  const [durationSeconds, setDurationSeconds] = useState<number>(() => {
    return Math.max(1, safeLoadJson<number>(STORAGE_KEYS.LAST_DURATION, 300));
  });
  const [intervalConfig, setIntervalConfig] = useState<IntervalConfig>(() => {
    return safeLoadJson<IntervalConfig>(STORAGE_KEYS.LAST_INTERVALS, DEFAULT_INTERVAL_CONFIG);
  });
  const [customPresets, setCustomPresets] = useState<TimerPreset[]>(() => {
    return safeLoadJson<TimerPreset[]>(STORAGE_KEYS.PRESETS, []);
  });

  // Active runtime state
  const [status, setStatus] = useState<TimerStatus>('idle');
  const [phase, setPhase] = useState<'work' | 'rest'>('work');
  const [currentRound, setCurrentRound] = useState<number>(1);
  const [phaseTotalMs, setPhaseTotalMs] = useState<number>(() => durationSeconds * 1000);
  const [remainingMs, setRemainingMs] = useState<number>(() => durationSeconds * 1000);

  // UI state
  const [desktopTab, setDesktopTab] = useState<'intervals' | 'presets'>('intervals');
  const [mobileSheet, setMobileSheet] = useState<'intervals' | 'presets' | null>(null);
  const [isTimeEditorOpen, setIsTimeEditorOpen] = useState(false);
  const [zenMode, setZenMode] = useState(false);
  const [pulseKey, setPulseKey] = useState(0);
  const [alertToast, setAlertToast] = useState<AlertToast | null>(null);

  // High-precision timing refs
  const isRunningRef = useRef<boolean>(false);
  const endTimestampRef = useRef<number>(0);
  const firedAlertsRef = useRef<Set<string>>(new Set());
  const lastRecurringStepRef = useRef<number>(0);
  const toastTimerRef = useRef<number | null>(null);
  const wakeLockRef = useRef<WakeLockSentinel | null>(null);

  // Sync dark class & theme-color meta tag
  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(STORAGE_KEYS.THEME, isDark ? 'dark' : 'light');
    } catch {
      // Ignore storage failures
    }
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', isDark ? '#0B0D11' : '#F6F7F9');
    }
  }, [isDark]);

  // Persist user preferences
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.SOUND, JSON.stringify(soundEnabled));
      localStorage.setItem(STORAGE_KEYS.HAPTICS, JSON.stringify(hapticsEnabled));
      localStorage.setItem(STORAGE_KEYS.TONE, JSON.stringify(soundTone));
      localStorage.setItem(STORAGE_KEYS.VOLUME, JSON.stringify(volume));
      localStorage.setItem(STORAGE_KEYS.LAST_DURATION, JSON.stringify(durationSeconds));
      localStorage.setItem(STORAGE_KEYS.LAST_INTERVALS, JSON.stringify(intervalConfig));
      localStorage.setItem(STORAGE_KEYS.PRESETS, JSON.stringify(customPresets));
    } catch {
      // Ignore storage quota errors
    }
  }, [soundEnabled, hapticsEnabled, soundTone, volume, durationSeconds, intervalConfig, customPresets]);

  // Cleanup any playing alarm on unmount
  useEffect(() => {
    return () => {
      isRunningRef.current = false;
      stopCompletionAlarm();
    };
  }, []);

  const hapticTap = useCallback(() => {
    triggerHaptic('tap', hapticsEnabled, false);
  }, [hapticsEnabled]);

  const showAlertToast = useCallback((message: string, kind: AlertToast['kind']) => {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    setAlertToast({
      id: `${Date.now()}`,
      message,
      kind,
      timestamp: Date.now(),
    });
    setPulseKey((k) => k + 1);
    toastTimerRef.current = window.setTimeout(() => {
      setAlertToast(null);
    }, 3000);
  }, []);

  const fireIntervalFeedback = useCallback(
    (message: string, kind: AlertToast['kind']) => {
      showAlertToast(message, kind);
      if (soundEnabled) {
        if (kind === 'complete') {
          startCompletionAlarm(soundTone, volume);
        } else {
          void playAlertTone(soundTone, 'interval', volume);
        }
      }
      triggerHaptic(kind === 'complete' ? 'complete' : 'interval', hapticsEnabled, false);
    },
    [showAlertToast, soundEnabled, soundTone, volume, hapticsEnabled]
  );

  // Screen Wake Lock management while timer runs
  useEffect(() => {
    let active = true;
    const acquireWakeLock = async () => {
      if (status === 'running' && 'wakeLock' in navigator) {
        try {
          const sentinel = await navigator.wakeLock.request('screen');
          if (active) {
            wakeLockRef.current = sentinel;
          } else {
            sentinel.release().catch(() => {});
          }
        } catch {
          // Wake Lock may fail on low battery or unsupported environments
        }
      }
    };

    const releaseWakeLock = () => {
      if (wakeLockRef.current) {
        wakeLockRef.current.release().catch(() => {});
        wakeLockRef.current = null;
      }
    };

    if (status === 'running') {
      void acquireWakeLock();
    } else {
      releaseWakeLock();
    }

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible' && status === 'running') {
        void acquireWakeLock();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      active = false;
      document.removeEventListener('visibilitychange', onVisibilityChange);
      releaseWakeLock();
    };
  }, [status]);

  // Live document title sync
  useEffect(() => {
    if (status === 'running') {
      const formatted = formatDuration(remainingMs / 1000).display;
      const prefix = phase === 'rest' ? 'Rest · ' : '';
      document.title = `${prefix}${formatted} · Nova Timer Free`;
    } else if (status === 'paused') {
      const formatted = formatDuration(remainingMs / 1000).display;
      document.title = `Paused (${formatted}) · Nova Timer Free`;
    } else {
      document.title = 'Nova Timer Free';
    }
  }, [status, remainingMs, phase]);

  // Core drift-free countdown loop (single guarded rAF + background-only interval)
  useEffect(() => {
    if (status !== 'running') {
      isRunningRef.current = false;
      return;
    }

    isRunningRef.current = true;
    let cancelled = false;
    let rafId = 0;

    const tick = () => {
      if (cancelled || !isRunningRef.current) return;

      const now = Date.now();
      const nextRemaining = Math.max(0, endTimestampRef.current - now);
      setRemainingMs(nextRemaining);

      // Evaluate interval alerts only during 'work' phase and before hitting 0
      if (phase === 'work' && nextRemaining > 150) {
        const totalSec = phaseTotalMs / 1000;
        const elapsedMs = Math.max(0, phaseTotalMs - nextRemaining);
        const elapsedSec = elapsedMs / 1000;
        const remainingSec = nextRemaining / 1000;

        // 1. Recurring interval check
        if (intervalConfig.recurringEnabled && intervalConfig.recurringSeconds >= 5) {
          const step = Math.floor(elapsedSec / intervalConfig.recurringSeconds);
          if (step > lastRecurringStepRef.current && nextRemaining > 500) {
            lastRecurringStepRef.current = step;
            fireIntervalFeedback(
              `${formatDuration(intervalConfig.recurringSeconds).compact} interval`,
              'interval'
            );
          }
        }

        // 2. Halfway alert check
        if (intervalConfig.halfwayEnabled && totalSec >= 4) {
          const halfKey = `r${currentRound}-halfway`;
          if (elapsedMs >= phaseTotalMs / 2 && !firedAlertsRef.current.has(halfKey)) {
            firedAlertsRef.current.add(halfKey);
            fireIntervalFeedback('Halfway point', 'checkpoint');
          }
        }

        // 3. Custom checkpoint checks
        for (const cp of intervalConfig.checkpoints) {
          if (!cp.enabled || cp.seconds <= 0 || cp.seconds >= totalSec) continue;
          const cpKey = `r${currentRound}-${cp.id}`;
          if (firedAlertsRef.current.has(cpKey)) continue;

          const shouldFire =
            cp.mode === 'remaining'
              ? remainingSec <= cp.seconds
              : elapsedSec >= cp.seconds;

          if (shouldFire) {
            firedAlertsRef.current.add(cpKey);
            fireIntervalFeedback(cp.label, 'checkpoint');
          }
        }
      }

      // Phase / Timer completion
      if (nextRemaining <= 0) {
        if (phase === 'work' && currentRound < intervalConfig.rounds) {
          if (intervalConfig.restSeconds > 0) {
            const restMs = intervalConfig.restSeconds * 1000;
            setPhase('rest');
            setPhaseTotalMs(restMs);
            setRemainingMs(restMs);
            endTimestampRef.current = Date.now() + restMs;
            fireIntervalFeedback(`Rest · ${intervalConfig.restSeconds}s`, 'round');
          } else {
            const nextRound = currentRound + 1;
            const workMs = durationSeconds * 1000;
            firedAlertsRef.current.clear();
            lastRecurringStepRef.current = 0;
            setCurrentRound(nextRound);
            setPhase('work');
            setPhaseTotalMs(workMs);
            setRemainingMs(workMs);
            endTimestampRef.current = Date.now() + workMs;
            fireIntervalFeedback(`Round ${nextRound} of ${intervalConfig.rounds}`, 'round');
          }
        } else if (phase === 'rest') {
          const nextRound = currentRound + 1;
          const workMs = durationSeconds * 1000;
          firedAlertsRef.current.clear();
          lastRecurringStepRef.current = 0;
          setCurrentRound(nextRound);
          setPhase('work');
          setPhaseTotalMs(workMs);
          setRemainingMs(workMs);
          endTimestampRef.current = Date.now() + workMs;
          fireIntervalFeedback(`Round ${nextRound} of ${intervalConfig.rounds}`, 'round');
        } else {
          isRunningRef.current = false;
          cancelled = true;
          setStatus('completed');
          setRemainingMs(0);
          fireIntervalFeedback(
            intervalConfig.rounds > 1 ? 'All rounds complete' : 'Timer complete',
            'complete'
          );
        }
      }
    };

    const runFrame = () => {
      if (cancelled || !isRunningRef.current) return;
      tick();
      if (!cancelled && isRunningRef.current) {
        rafId = window.requestAnimationFrame(runFrame);
      }
    };

    rafId = window.requestAnimationFrame(runFrame);
    const bgInterval = window.setInterval(() => {
      if (!cancelled && isRunningRef.current && document.hidden) {
        tick();
      }
    }, 250);

    return () => {
      cancelled = true;
      isRunningRef.current = false;
      window.cancelAnimationFrame(rafId);
      window.clearInterval(bgInterval);
    };
  }, [
    status,
    phase,
    phaseTotalMs,
    currentRound,
    durationSeconds,
    intervalConfig,
    fireIntervalFeedback,
  ]);

  // Core Actions — synchronous ref guards + state updates first
  const startTimer = useCallback(() => {
    stopCompletionAlarm();

    if (status === 'completed' || remainingMs <= 0) {
      const freshMs = durationSeconds * 1000;
      firedAlertsRef.current.clear();
      lastRecurringStepRef.current = 0;
      endTimestampRef.current = Date.now() + freshMs;
      isRunningRef.current = true;
      setPhase('work');
      setCurrentRound(1);
      setPhaseTotalMs(freshMs);
      setRemainingMs(freshMs);
      setStatus('running');
    } else {
      endTimestampRef.current = Date.now() + remainingMs;
      isRunningRef.current = true;
      setStatus('running');
    }

    unlockAudio();
    triggerHaptic('start', hapticsEnabled, false);
  }, [status, remainingMs, durationSeconds, hapticsEnabled]);

  const pauseTimer = useCallback(() => {
    isRunningRef.current = false;
    stopCompletionAlarm();
    const snap = Math.max(0, endTimestampRef.current - Date.now());
    setRemainingMs(snap);
    setStatus('paused');
    triggerHaptic('pause', hapticsEnabled, false);
  }, [hapticsEnabled]);

  const togglePlayPause = useCallback(() => {
    if (status === 'running') {
      pauseTimer();
    } else {
      startTimer();
    }
  }, [status, pauseTimer, startTimer]);

  const resetTimer = useCallback(
    (newDurationSec?: number) => {
      isRunningRef.current = false;
      endTimestampRef.current = 0;
      stopCompletionAlarm();
      const targetSec = newDurationSec ?? durationSeconds;
      const ms = targetSec * 1000;
      firedAlertsRef.current.clear();
      lastRecurringStepRef.current = 0;
      setStatus('idle');
      setPhase('work');
      setCurrentRound(1);
      setPhaseTotalMs(ms);
      setRemainingMs(ms);
      setAlertToast(null);
      triggerHaptic('tap', hapticsEnabled, false);
    },
    [durationSeconds, hapticsEnabled]
  );

  const handleToggleSound = useCallback(() => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    if (!next) {
      stopCompletionAlarm();
      showAlertToast('Sound muted', 'interval');
    } else {
      unlockAudio();
      void playAlertTone(soundTone, 'interval', volume);
      showAlertToast('Sound on', 'interval');
    }
    triggerHaptic('tap', hapticsEnabled, false);
  }, [soundEnabled, soundTone, volume, hapticsEnabled, showAlertToast]);

  const handleChangeSoundTone = useCallback(
    (tone: SoundTone) => {
      setSoundTone(tone);
      hapticTap();
      if (soundEnabled) {
        unlockAudio();
        void playAlertTone(tone, 'interval', volume);
      }
    },
    [soundEnabled, volume, hapticTap]
  );

  const handleApplyDuration = useCallback(
    (sec: number) => {
      setDurationSeconds(sec);
      resetTimer(sec);
    },
    [resetTimer]
  );

  const adjustTimeLive = useCallback(
    (deltaSeconds: number) => {
      if (status === 'idle' || status === 'completed') {
        const nextSec = Math.max(5, durationSeconds + deltaSeconds);
        setDurationSeconds(nextSec);
        resetTimer(nextSec);
        return;
      }

      const deltaMs = deltaSeconds * 1000;
      const currentSnap =
        status === 'running'
          ? Math.max(0, endTimestampRef.current - Date.now())
          : remainingMs;
      const nextRem = Math.max(1000, currentSnap + deltaMs);

      if (status === 'running') {
        endTimestampRef.current = Date.now() + nextRem;
      }
      setRemainingMs(nextRem);
      if (nextRem > phaseTotalMs) {
        setPhaseTotalMs(nextRem);
      }

      unlockAudio();
      triggerHaptic('adjust', hapticsEnabled, false);
    },
    [status, durationSeconds, remainingMs, phaseTotalMs, hapticsEnabled, resetTimer]
  );

  const handleSelectPreset = (preset: TimerPreset) => {
    isRunningRef.current = false;
    endTimestampRef.current = 0;
    stopCompletionAlarm();
    setDurationSeconds(preset.durationSeconds);
    setIntervalConfig(preset.intervalConfig);
    const ms = preset.durationSeconds * 1000;
    firedAlertsRef.current.clear();
    lastRecurringStepRef.current = 0;
    setStatus('idle');
    setPhase('work');
    setCurrentRound(1);
    setPhaseTotalMs(ms);
    setRemainingMs(ms);
    setMobileSheet(null);
  };

  const handleSavePreset = (name: string) => {
    const newPreset: TimerPreset = {
      id: `custom-${Date.now()}`,
      name,
      durationSeconds,
      intervalConfig: JSON.parse(JSON.stringify(intervalConfig)),
      isCustom: true,
    };
    setCustomPresets((prev) => [newPreset, ...prev]);
    showAlertToast(`Saved "${name}"`, 'checkpoint');
  };

  const handleDeletePreset = (id: string) => {
    setCustomPresets((prev) => prev.filter((p) => p.id !== id));
  };

  const handleTestAlert = () => {
    unlockAudio();
    if (!soundEnabled) {
      setSoundEnabled(true);
    }
    void playAlertTone(soundTone, 'complete', volume);
    triggerHaptic('interval', hapticsEnabled, false);
    showAlertToast('Sound & alert preview', 'interval');
  };

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (isTimeEditorOpen) return;

      if (e.code === 'Space') {
        e.preventDefault();
        togglePlayPause();
      } else if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        resetTimer();
      } else if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        handleToggleSound();
      } else if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        setZenMode((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isTimeEditorOpen, togglePlayPause, resetTimer, handleToggleSound]);

  const activeAlertCount =
    (intervalConfig.recurringEnabled ? 1 : 0) +
    (intervalConfig.halfwayEnabled ? 1 : 0) +
    intervalConfig.checkpoints.filter((c) => c.enabled).length +
    (intervalConfig.rounds > 1 ? 1 : 0);

  const intervalSummaryParts: string[] = [];
  if (intervalConfig.recurringEnabled) {
    intervalSummaryParts.push(`Every ${formatDuration(intervalConfig.recurringSeconds).compact}`);
  }
  if (intervalConfig.halfwayEnabled) {
    intervalSummaryParts.push('Halfway');
  }
  const enabledCps = intervalConfig.checkpoints.filter((c) => c.enabled).length;
  if (enabledCps > 0) {
    intervalSummaryParts.push(`${enabledCps} checkpoint${enabledCps > 1 ? 's' : ''}`);
  }
  if (intervalConfig.rounds > 1) {
    intervalSummaryParts.push(`${intervalConfig.rounds} rounds`);
  }

  const allPresets = [...customPresets, ...BUILTIN_PRESETS];

  return (
    <div className="min-h-[100dvh] flex flex-col bg-[#F6F7F9] dark:bg-[#0B0D11] text-slate-900 dark:text-slate-100 transition-colors duration-200">
      {/* Compact Top Bar (<= 56px) */}
      <header className="sticky top-0 z-30 h-14 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 bg-[#F6F7F9]/85 dark:bg-[#0B0D11]/85 backdrop-blur-md border-b border-slate-200/80 dark:border-white/[0.06]">
        <div className="flex items-center gap-3 min-w-0">
          <span className="font-display text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0">
            Nova Timer Free
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleToggleSound}
            aria-label={soundEnabled ? 'Mute sound alerts' : 'Enable sound alerts'}
            title={soundEnabled ? 'Sound on (M)' : 'Sound muted (M)'}
            className={`min-h-[40px] px-3 flex items-center justify-center gap-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              soundEnabled
                ? 'bg-slate-200/70 dark:bg-white/[0.07] text-slate-800 dark:text-slate-100 hover:bg-slate-300/70 dark:hover:bg-white/[0.12]'
                : 'bg-rose-500/10 text-rose-600 dark:text-rose-400 hover:bg-rose-500/15'
            }`}
          >
            {soundEnabled ? (
              <>
                <Volume2 className="w-4 h-4 text-amber-500 shrink-0" />
                <span>Sound</span>
              </>
            ) : (
              <>
                <VolumeX className="w-4 h-4 shrink-0" />
                <span>Muted</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              hapticTap();
              setZenMode((v) => !v);
            }}
            aria-label={zenMode ? 'Exit focus view' : 'Enter focus view'}
            title={zenMode ? 'Show controls (F)' : 'Focus view (F)'}
            className="hidden sm:flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-white/[0.07] transition-colors cursor-pointer"
          >
            {zenMode ? <Minimize2 className="w-[18px] h-[18px]" /> : <Maximize2 className="w-[18px] h-[18px]" />}
          </button>

          <button
            type="button"
            onClick={() => {
              hapticTap();
              setIsDark((d) => !d);
            }}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            title={isDark ? 'Light mode' : 'Dark mode'}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-white/[0.07] transition-colors cursor-pointer"
          >
            {isDark ? <Sun className="w-[19px] h-[19px]" /> : <Moon className="w-[19px] h-[19px]" />}
          </button>
        </div>
      </header>

      {/* Main Responsive Timer Workspace */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-6 lg:py-8 flex flex-col justify-center">
        <div
          className={`grid gap-8 items-center ${
            zenMode ? 'grid-cols-1' : 'grid-cols-1 lg:grid-cols-[1fr_390px] xl:grid-cols-[1fr_410px]'
          }`}
        >
          {/* Left / Center Stage: Curved Timer Instrument */}
          <section className="flex flex-col items-center justify-center">
            {/* Live Alert Toast OR Quiet Interval Metadata */}
            <div className="min-h-[28px] mb-2 sm:mb-4 flex items-center justify-center text-center">
              {alertToast ? (
                <div
                  key={alertToast.id}
                  role="status"
                  aria-live="polite"
                  className="flex items-center gap-2 text-xs font-semibold text-amber-600 dark:text-amber-400 animate-[fadeIn_150ms_ease-out]"
                >
                  <BellRing className="w-3.5 h-3.5 shrink-0" />
                  <span>{alertToast.message}</span>
                </div>
              ) : intervalSummaryParts.length > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    hapticTap();
                    setMobileSheet('intervals');
                    setDesktopTab('intervals');
                  }}
                  className="text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 transition-colors cursor-pointer lg:cursor-default"
                >
                  {intervalSummaryParts.join(' · ')}
                </button>
              ) : (
                <span className="text-xs text-slate-400 dark:text-slate-500">
                  Countdown timer
                </span>
              )}
            </div>

            {/* Curved Dial */}
            <TimerDial
              remainingMs={remainingMs}
              totalMs={phaseTotalMs}
              status={status}
              phase={phase}
              currentRound={currentRound}
              totalRounds={intervalConfig.rounds}
              intervalConfig={intervalConfig}
              pulseKey={pulseKey}
              zenMode={zenMode}
              onEditTime={() => {
                hapticTap();
                setIsTimeEditorOpen(true);
              }}
            />

            {/* Quick Live Time Adjustments */}
            <div className="mt-4 sm:mt-6 flex items-center justify-center gap-2">
              {[
                { label: '-1m', delta: -60 },
                { label: '-15s', delta: -15 },
              ].map((btn) => (
                <button
                  key={btn.label}
                  type="button"
                  onClick={() => adjustTimeLive(btn.delta)}
                  className="min-h-[44px] px-3.5 rounded-xl bg-white dark:bg-[#13161D] border border-slate-200/80 dark:border-white/[0.07] text-xs font-semibold text-slate-600 dark:text-slate-300 hover:border-slate-300 dark:hover:border-white/20 active:scale-[0.96] transition-all cursor-pointer tabular-timer"
                >
                  {btn.label}
                </button>
              ))}

              <button
                type="button"
                onClick={() => {
                  hapticTap();
                  setIsTimeEditorOpen(true);
                }}
                disabled={status === 'running'}
                className="min-h-[44px] px-4 rounded-xl bg-white dark:bg-[#13161D] border border-slate-200/80 dark:border-white/[0.07] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-amber-500/50 disabled:opacity-40 disabled:pointer-events-none active:scale-[0.96] transition-all cursor-pointer whitespace-nowrap"
              >
                Set Time
              </button>

              {[
                { label: '+15s', delta: 15 },
                { label: '+1m', delta: 60 },
              ].map((btn) => (
                <button
                  key={btn.label}
                  type="button"
                  onClick={() => adjustTimeLive(btn.delta)}
                  className="min-h-[44px] px-3.5 rounded-xl bg-white dark:bg-[#13161D] border border-slate-200/80 dark:border-white/[0.07] text-xs font-semibold text-slate-600 dark:text-slate-300 hover:border-slate-300 dark:hover:border-white/20 active:scale-[0.96] transition-all cursor-pointer tabular-timer"
                >
                  {btn.label}
                </button>
              ))}
            </div>

            {/* Primary Action Controls (Ergonomic Thumb Reach) */}
            <div className="mt-5 sm:mt-7 w-full max-w-sm flex items-center gap-3">
              <button
                type="button"
                onClick={togglePlayPause}
                className={`flex-1 min-h-[56px] rounded-2xl font-display font-semibold text-base flex items-center justify-center gap-2.5 active:scale-[0.97] transition-all cursor-pointer shadow-sm ${
                  status === 'running'
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-950 hover:opacity-95'
                    : 'bg-amber-500 hover:bg-amber-600 text-slate-950'
                }`}
              >
                {status === 'running' ? (
                  <>
                    <Pause className="w-5 h-5 fill-current" />
                    <span>Pause</span>
                  </>
                ) : (
                  <>
                    <Play className="w-5 h-5 fill-current" />
                    <span>
                      {status === 'paused' ? 'Resume' : status === 'completed' ? 'Restart' : 'Start'}
                    </span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => resetTimer()}
                aria-label="Reset timer"
                className="min-h-[56px] min-w-[56px] px-5 rounded-2xl bg-white dark:bg-[#13161D] border border-slate-200/90 dark:border-white/[0.08] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] font-medium text-sm flex items-center justify-center gap-2 active:scale-[0.97] transition-all cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span className="hidden sm:inline">Reset</span>
              </button>
            </div>

            {/* Mobile Thumb-Zone Sheet Triggers (Hidden on Desktop lg+) */}
            {!zenMode && (
              <div className="mt-4 w-full max-w-sm grid grid-cols-2 gap-2.5 lg:hidden">
                <button
                  type="button"
                  onClick={() => {
                    hapticTap();
                    setMobileSheet('intervals');
                  }}
                  className="min-h-[46px] px-4 rounded-2xl bg-white dark:bg-[#13161D] border border-slate-200/80 dark:border-white/[0.07] text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center justify-center gap-2 active:scale-[0.98] transition-all cursor-pointer"
                >
                  <SlidersHorizontal className="w-4 h-4 text-amber-500" />
                  <span>
                    Intervals{activeAlertCount > 0 ? ` · ${activeAlertCount}` : ''}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    hapticTap();
                    setMobileSheet('presets');
                  }}
                  className="min-h-[46px] px-4 rounded-2xl bg-white dark:bg-[#13161D] border border-slate-200/80 dark:border-white/[0.07] text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center justify-center gap-2 active:scale-[0.98] transition-all cursor-pointer"
                >
                  <Bookmark className="w-4 h-4 text-amber-500" />
                  <span>Presets</span>
                </button>
              </div>
            )}
          </section>

          {/* Desktop Side Panel */}
          {!zenMode && (
            <aside className="hidden lg:flex flex-col bg-white dark:bg-[#13161D] border border-slate-200/80 dark:border-white/[0.07] rounded-3xl p-5 max-h-[calc(100dvh-7rem)] overflow-y-auto">
              <div className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-slate-100 dark:bg-[#0B0D11] mb-4 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    hapticTap();
                    setDesktopTab('intervals');
                  }}
                  className={`min-h-[40px] rounded-xl text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                    desktopTab === 'intervals'
                      ? 'bg-white dark:bg-[#191D26] text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  Intervals{activeAlertCount > 0 ? ` (${activeAlertCount})` : ''}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    hapticTap();
                    setDesktopTab('presets');
                  }}
                  className={`min-h-[40px] rounded-xl text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                    desktopTab === 'presets'
                      ? 'bg-white dark:bg-[#191D26] text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  Presets
                </button>
              </div>

              {desktopTab === 'intervals' ? (
                <IntervalsPanel
                  config={intervalConfig}
                  totalDurationSeconds={durationSeconds}
                  soundEnabled={soundEnabled}
                  soundTone={soundTone}
                  volume={volume}
                  hapticsEnabled={hapticsEnabled}
                  onChangeConfig={setIntervalConfig}
                  onToggleSound={handleToggleSound}
                  onChangeSoundTone={handleChangeSoundTone}
                  onChangeVolume={setVolume}
                  onToggleHaptics={() => {
                    const next = !hapticsEnabled;
                    setHapticsEnabled(next);
                    if (next) triggerHaptic('start', true, false);
                  }}
                  onTestAlert={handleTestAlert}
                  onHapticTap={hapticTap}
                />
              ) : (
                <PresetsPanel
                  presets={allPresets}
                  activeDurationSeconds={durationSeconds}
                  activeIntervalConfig={intervalConfig}
                  onSelectPreset={handleSelectPreset}
                  onQuickDuration={handleApplyDuration}
                  onSavePreset={handleSavePreset}
                  onDeletePreset={handleDeletePreset}
                  onHapticTap={hapticTap}
                />
              )}
            </aside>
          )}
        </div>
      </main>

      {/* Mobile Bottom Sheet for Intervals / Presets */}
      {mobileSheet && (
        <div
          className="fixed inset-0 z-50 flex items-end bg-black/60 backdrop-blur-sm lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label={mobileSheet === 'intervals' ? 'Interval alerts' : 'Timer presets'}
          onClick={() => setMobileSheet(null)}
        >
          <div
            className="w-full max-h-[84dvh] flex flex-col bg-white dark:bg-[#13161D] border-t border-slate-200 dark:border-white/[0.08] rounded-t-3xl shadow-2xl pb-safe"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="pt-3 px-5 pb-3 border-b border-slate-200/80 dark:border-white/[0.07] shrink-0">
              <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-slate-300 dark:bg-white/15" />
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#0B0D11]">
                  <button
                    type="button"
                    onClick={() => {
                      hapticTap();
                      setMobileSheet('intervals');
                    }}
                    className={`min-h-[36px] px-3.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                      mobileSheet === 'intervals'
                        ? 'bg-white dark:bg-[#191D26] text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    Intervals
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      hapticTap();
                      setMobileSheet('presets');
                    }}
                    className={`min-h-[36px] px-3.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                      mobileSheet === 'presets'
                        ? 'bg-white dark:bg-[#191D26] text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    Presets
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setMobileSheet(null)}
                  aria-label="Close panel"
                  className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="overflow-y-auto px-5 py-3">
              {mobileSheet === 'intervals' ? (
                <IntervalsPanel
                  config={intervalConfig}
                  totalDurationSeconds={durationSeconds}
                  soundEnabled={soundEnabled}
                  soundTone={soundTone}
                  volume={volume}
                  hapticsEnabled={hapticsEnabled}
                  onChangeConfig={setIntervalConfig}
                  onToggleSound={handleToggleSound}
                  onChangeSoundTone={handleChangeSoundTone}
                  onChangeVolume={setVolume}
                  onToggleHaptics={() => {
                    const next = !hapticsEnabled;
                    setHapticsEnabled(next);
                    if (next) triggerHaptic('start', true, false);
                  }}
                  onTestAlert={handleTestAlert}
                  onHapticTap={hapticTap}
                />
              ) : (
                <PresetsPanel
                  presets={allPresets}
                  activeDurationSeconds={durationSeconds}
                  activeIntervalConfig={intervalConfig}
                  onSelectPreset={handleSelectPreset}
                  onQuickDuration={(sec) => {
                    handleApplyDuration(sec);
                    setMobileSheet(null);
                  }}
                  onSavePreset={handleSavePreset}
                  onDeletePreset={handleDeletePreset}
                  onHapticTap={hapticTap}
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Custom Time Editor Modal / Sheet */}
      <TimeEditorModal
        isOpen={isTimeEditorOpen}
        initialSeconds={durationSeconds}
        onClose={() => setIsTimeEditorOpen(false)}
        onApply={handleApplyDuration}
        onHapticTap={hapticTap}
      />
    </div>
  );
}
