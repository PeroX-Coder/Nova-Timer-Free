import React, { useState } from 'react';
import { Bell, Plus, Trash2, Volume2, VolumeX, Repeat, Flag, Vibrate } from 'lucide-react';
import type { IntervalCheckpoint, IntervalConfig, SoundTone } from '../types/timer';
import { formatDuration } from '../utils/formatTime';
import { SOUND_TONE_LABELS } from '../utils/audio';

interface IntervalsPanelProps {
  config: IntervalConfig;
  totalDurationSeconds: number;
  soundEnabled: boolean;
  soundTone: SoundTone;
  volume: number;
  hapticsEnabled: boolean;
  onChangeConfig: (next: IntervalConfig) => void;
  onToggleSound: () => void;
  onChangeSoundTone: (tone: SoundTone) => void;
  onChangeVolume: (vol: number) => void;
  onToggleHaptics: () => void;
  onTestAlert: () => void;
  onHapticTap: () => void;
}

const RECURRING_QUICK = [
  { label: '15s', sec: 15 },
  { label: '30s', sec: 30 },
  { label: '1m', sec: 60 },
  { label: '2m', sec: 120 },
  { label: '5m', sec: 300 },
];

const REST_QUICK = [0, 15, 30, 60];

export const IntervalsPanel: React.FC<IntervalsPanelProps> = ({
  config,
  totalDurationSeconds,
  soundEnabled,
  soundTone,
  volume,
  hapticsEnabled,
  onChangeConfig,
  onToggleSound,
  onChangeSoundTone,
  onChangeVolume,
  onToggleHaptics,
  onTestAlert,
  onHapticTap,
}) => {
  const [cpMinutes, setCpMinutes] = useState(1);
  const [cpSeconds, setCpSeconds] = useState(0);
  const [cpMode, setCpMode] = useState<'remaining' | 'elapsed'>('remaining');
  const [cpLabel, setCpLabel] = useState('');
  const [cpError, setCpError] = useState<string | null>(null);

  const toggleRecurring = () => {
    onHapticTap();
    onChangeConfig({
      ...config,
      recurringEnabled: !config.recurringEnabled,
    });
  };

  const setRecurringSeconds = (sec: number) => {
    onHapticTap();
    onChangeConfig({
      ...config,
      recurringEnabled: true,
      recurringSeconds: Math.max(5, Math.min(3600, sec)),
    });
  };

  const toggleHalfway = () => {
    onHapticTap();
    onChangeConfig({
      ...config,
      halfwayEnabled: !config.halfwayEnabled,
    });
  };

  const handleAddCheckpoint = (e: React.FormEvent) => {
    e.preventDefault();
    const totalCpSec = cpMinutes * 60 + cpSeconds;
    if (totalCpSec <= 0) {
      setCpError('Enter a time greater than 0 seconds.');
      return;
    }
    if (totalCpSec >= totalDurationSeconds) {
      setCpError(`Must be less than timer duration (${formatDuration(totalDurationSeconds).compact}).`);
      return;
    }
    setCpError(null);
    onHapticTap();

    const formatted = formatDuration(totalCpSec).display;
    const newCp: IntervalCheckpoint = {
      id: `cp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      seconds: totalCpSec,
      mode: cpMode,
      label: cpLabel.trim() || `${formatted} ${cpMode}`,
      enabled: true,
    };

    onChangeConfig({
      ...config,
      checkpoints: [...config.checkpoints, newCp],
    });
    setCpLabel('');
  };

  const toggleCheckpoint = (id: string) => {
    onHapticTap();
    onChangeConfig({
      ...config,
      checkpoints: config.checkpoints.map((c) =>
        c.id === id ? { ...c, enabled: !c.enabled } : c
      ),
    });
  };

  const removeCheckpoint = (id: string) => {
    onHapticTap();
    onChangeConfig({
      ...config,
      checkpoints: config.checkpoints.filter((c) => c.id !== id),
    });
  };

  const volumePercent = Math.round(volume * 100);

  return (
    <div className="divide-y divide-slate-200 dark:divide-white/[0.07]">
      {/* Section 1: Recurring Interval Chime */}
      <section className="py-4 first:pt-1">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Repeat className="w-4 h-4 text-amber-500 shrink-0" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Recurring Alert
              </h3>
            </div>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {config.recurringEnabled
                ? `Alert every ${formatDuration(config.recurringSeconds).compact}`
                : 'Off · Repeat alert at fixed intervals'}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={config.recurringEnabled}
            aria-label="Toggle recurring interval alert"
            onClick={toggleRecurring}
            className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
              config.recurringEnabled
                ? 'bg-amber-500'
                : 'bg-slate-200 dark:bg-white/10'
            }`}
          >
            <span
              className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform duration-150 ${
                config.recurringEnabled ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          {RECURRING_QUICK.map((item) => {
            const active = config.recurringEnabled && config.recurringSeconds === item.sec;
            return (
              <button
                key={item.sec}
                type="button"
                onClick={() => setRecurringSeconds(item.sec)}
                className={`min-h-[38px] px-3 rounded-xl text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-amber-500 text-slate-950 font-semibold'
                    : 'bg-slate-100 dark:bg-[#191D26] text-slate-700 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-white/[0.08]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
          <div className="ml-auto flex items-center gap-1">
            <button
              type="button"
              onClick={() => setRecurringSeconds(config.recurringSeconds - 15)}
              aria-label="Decrease recurring interval by 15 seconds"
              className="min-h-[38px] min-w-[38px] rounded-xl bg-slate-100 dark:bg-[#191D26] text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/[0.08] cursor-pointer"
            >
              -15s
            </button>
            <button
              type="button"
              onClick={() => setRecurringSeconds(config.recurringSeconds + 15)}
              aria-label="Increase recurring interval by 15 seconds"
              className="min-h-[38px] min-w-[38px] rounded-xl bg-slate-100 dark:bg-[#191D26] text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/[0.08] cursor-pointer"
            >
              +15s
            </button>
          </div>
        </div>
      </section>

      {/* Section 2: Halfway & Custom Checkpoints */}
      <section className="py-4">
        <div className="flex items-center justify-between gap-3 mb-3">
          <div>
            <div className="flex items-center gap-2">
              <Flag className="w-4 h-4 text-amber-500 shrink-0" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Halfway Alert
              </h3>
            </div>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Single chime at 50% remaining
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={config.halfwayEnabled}
            aria-label="Toggle halfway alert"
            onClick={toggleHalfway}
            className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
              config.halfwayEnabled
                ? 'bg-amber-500'
                : 'bg-slate-200 dark:bg-white/10'
            }`}
          >
            <span
              className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform duration-150 ${
                config.halfwayEnabled ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        <div className="mt-4">
          <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
            Custom Checkpoints
          </h4>

          {config.checkpoints.length > 0 && (
            <ul className="space-y-1.5 mb-3">
              {config.checkpoints.map((cp) => (
                <li
                  key={cp.id}
                  className="flex items-center justify-between gap-2 rounded-xl bg-slate-100/80 dark:bg-[#191D26] px-3 py-2"
                >
                  <button
                    type="button"
                    onClick={() => toggleCheckpoint(cp.id)}
                    className="flex-1 text-left flex items-center gap-2.5 min-h-[32px] cursor-pointer"
                  >
                    <span
                      className={`h-2 w-2 rounded-full shrink-0 ${
                        cp.enabled ? 'bg-amber-500' : 'bg-slate-400 dark:bg-slate-600'
                      }`}
                    />
                    <span
                      className={`text-xs font-medium truncate ${
                        cp.enabled
                          ? 'text-slate-900 dark:text-slate-100'
                          : 'text-slate-400 dark:text-slate-500 line-through'
                      }`}
                    >
                      {cp.label}
                    </span>
                    <span className="tabular-timer ml-auto text-xs text-slate-500 dark:text-slate-400 shrink-0">
                      {formatDuration(cp.seconds).display} {cp.mode === 'remaining' ? 'left' : 'in'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => removeCheckpoint(cp.id)}
                    aria-label={`Remove checkpoint ${cp.label}`}
                    className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}

          <form onSubmit={handleAddCheckpoint} className="space-y-2">
            <div className="flex items-center gap-1.5">
              <div className="flex items-center rounded-xl bg-slate-100 dark:bg-[#191D26] border border-slate-200/80 dark:border-white/[0.06] px-2.5 h-10">
                <input
                  type="number"
                  min={0}
                  max={180}
                  aria-label="Checkpoint minutes"
                  value={cpMinutes}
                  onChange={(e) => setCpMinutes(Math.max(0, parseInt(e.target.value, 10) || 0))}
                  className="tabular-timer w-9 bg-transparent text-center text-sm font-medium text-slate-900 dark:text-slate-100 focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                />
                <span className="text-xs text-slate-400">m</span>
                <input
                  type="number"
                  min={0}
                  max={59}
                  aria-label="Checkpoint seconds"
                  value={cpSeconds}
                  onChange={(e) =>
                    setCpSeconds(Math.max(0, Math.min(59, parseInt(e.target.value, 10) || 0)))
                  }
                  className="tabular-timer w-9 bg-transparent text-center text-sm font-medium text-slate-900 dark:text-slate-100 focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                />
                <span className="text-xs text-slate-400">s</span>
              </div>

              <select
                aria-label="Checkpoint trigger timing"
                value={cpMode}
                onChange={(e) => setCpMode(e.target.value as 'remaining' | 'elapsed')}
                className="h-10 rounded-xl bg-slate-100 dark:bg-[#191D26] border border-slate-200/80 dark:border-white/[0.06] px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none cursor-pointer"
              >
                <option value="remaining">left</option>
                <option value="elapsed">elapsed</option>
              </select>

              <input
                type="text"
                placeholder="Label (optional)"
                maxLength={24}
                value={cpLabel}
                onChange={(e) => setCpLabel(e.target.value)}
                className="flex-1 min-w-0 h-10 rounded-xl bg-slate-100 dark:bg-[#191D26] border border-slate-200/80 dark:border-white/[0.06] px-3 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-amber-500/60"
              />

              <button
                type="submit"
                aria-label="Add checkpoint"
                className="h-10 min-w-[40px] px-3 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-950 text-xs font-semibold flex items-center justify-center gap-1 hover:opacity-90 active:scale-95 transition-all cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Add</span>
              </button>
            </div>
            {cpError && (
              <p className="text-xs text-rose-500 dark:text-rose-400">{cpError}</p>
            )}
          </form>
        </div>
      </section>

      {/* Section 3: Rounds & Rest */}
      <section className="py-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Repeat Rounds
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {config.rounds > 1
                ? `${config.rounds} rounds${config.restSeconds > 0 ? ` · ${config.restSeconds}s rest` : ''}`
                : 'Single countdown'}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                onHapticTap();
                onChangeConfig({ ...config, rounds: Math.max(1, config.rounds - 1) });
              }}
              aria-label="Decrease rounds"
              className="min-h-[38px] min-w-[38px] rounded-xl bg-slate-100 dark:bg-[#191D26] text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-white/[0.08] cursor-pointer"
            >
              -
            </button>
            <span className="tabular-timer w-8 text-center text-sm font-semibold text-slate-900 dark:text-slate-100">
              {config.rounds}
            </span>
            <button
              type="button"
              onClick={() => {
                onHapticTap();
                onChangeConfig({ ...config, rounds: Math.min(20, config.rounds + 1) });
              }}
              aria-label="Increase rounds"
              className="min-h-[38px] min-w-[38px] rounded-xl bg-slate-100 dark:bg-[#191D26] text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-white/[0.08] cursor-pointer"
            >
              +
            </button>
          </div>
        </div>

        {config.rounds > 1 && (
          <div className="mt-3 flex items-center justify-between gap-2">
            <span className="text-xs text-slate-500 dark:text-slate-400">Rest between</span>
            <div className="flex items-center gap-1.5">
              {REST_QUICK.map((sec) => (
                <button
                  key={sec}
                  type="button"
                  onClick={() => {
                    onHapticTap();
                    onChangeConfig({ ...config, restSeconds: sec });
                  }}
                  className={`min-h-[34px] px-2.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                    config.restSeconds === sec
                      ? 'bg-sky-500 text-slate-950 font-semibold'
                      : 'bg-slate-100 dark:bg-[#191D26] text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/[0.08]'
                  }`}
                >
                  {sec === 0 ? 'None' : `${sec}s`}
                </button>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Section 4: Alarm Sound & Haptic Feedback */}
      <section className="py-4 last:pb-1 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Bell className="w-4 h-4 text-amber-500 shrink-0" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Alarm Sound
            </h3>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleSound}
              className={`min-h-[34px] px-2.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                soundEnabled
                  ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                  : 'bg-slate-100 dark:bg-[#191D26] text-slate-500 dark:text-slate-400'
              }`}
            >
              {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
              <span>{soundEnabled ? 'On' : 'Off'}</span>
            </button>

            <button
              type="button"
              onClick={onTestAlert}
              className="min-h-[34px] px-3 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-950 hover:opacity-90 text-xs font-semibold transition-opacity cursor-pointer whitespace-nowrap"
            >
              Test Sound
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
          {(Object.keys(SOUND_TONE_LABELS) as SoundTone[]).map((tone) => {
            const active = soundTone === tone;
            return (
              <button
                key={tone}
                type="button"
                onClick={() => onChangeSoundTone(tone)}
                className={`min-h-[40px] px-2.5 py-1.5 rounded-xl text-left transition-colors cursor-pointer ${
                  active
                    ? 'bg-amber-500/15 border border-amber-500/50 text-amber-700 dark:text-amber-300'
                    : 'bg-slate-100/80 dark:bg-[#191D26] border border-transparent text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-white/[0.06]'
                }`}
              >
                <span className="block text-xs font-semibold truncate">
                  {SOUND_TONE_LABELS[tone].name}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-3">
          {soundEnabled ? (
            <Volume2 className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
          ) : (
            <VolumeX className="w-4 h-4 text-slate-400 dark:text-slate-600 shrink-0" />
          )}
          <input
            type="range"
            min={0.1}
            max={1}
            step={0.05}
            aria-label="Alert volume"
            value={volume}
            onChange={(e) => onChangeVolume(parseFloat(e.target.value))}
            style={{
              background: `linear-gradient(to right, #f59e0b 0%, #f59e0b ${volumePercent}%, rgba(148, 163, 184, 0.3) ${volumePercent}%, rgba(148, 163, 184, 0.3) 100%)`,
            }}
            className="arc-slider w-full"
          />
          <span className="tabular-timer text-xs font-medium text-slate-500 dark:text-slate-400 w-9 text-right">
            {volumePercent}%
          </span>
        </div>

        {/* Haptic Vibration Switch (labeled clearly) */}
        <div className="pt-2 flex items-center justify-between gap-3 border-t border-slate-200/70 dark:border-white/[0.05]">
          <div>
            <div className="flex items-center gap-2">
              <Vibrate className="w-4 h-4 text-amber-500 shrink-0" />
              <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                Haptic Feedback
              </span>
            </div>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              Vibrate on alerts on supported mobile devices
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={hapticsEnabled}
            aria-label="Toggle haptic feedback"
            onClick={onToggleHaptics}
            className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
              hapticsEnabled
                ? 'bg-amber-500'
                : 'bg-slate-200 dark:bg-white/10'
            }`}
          >
            <span
              className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform duration-150 ${
                hapticsEnabled ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>
      </section>
    </div>
  );
};
