import React, { useState } from 'react';
import { BookmarkPlus, Trash2, Clock } from 'lucide-react';
import type { IntervalConfig, TimerPreset } from '../types/timer';
import { formatDuration } from '../utils/formatTime';

interface PresetsPanelProps {
  presets: TimerPreset[];
  activeDurationSeconds: number;
  activeIntervalConfig: IntervalConfig;
  onSelectPreset: (preset: TimerPreset) => void;
  onQuickDuration: (seconds: number) => void;
  onSavePreset: (name: string) => void;
  onDeletePreset: (id: string) => void;
  onHapticTap: () => void;
}

const STANDARD_DURATIONS = [
  { label: '1 min', sec: 60 },
  { label: '3 min', sec: 180 },
  { label: '5 min', sec: 300 },
  { label: '10 min', sec: 600 },
  { label: '15 min', sec: 900 },
  { label: '25 min', sec: 1500 },
  { label: '45 min', sec: 2700 },
  { label: '60 min', sec: 3600 },
];

export const PresetsPanel: React.FC<PresetsPanelProps> = ({
  presets,
  activeDurationSeconds,
  activeIntervalConfig,
  onSelectPreset,
  onQuickDuration,
  onSavePreset,
  onDeletePreset,
  onHapticTap,
}) => {
  const [name, setName] = useState('');

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    onHapticTap();
    onSavePreset(trimmed);
    setName('');
  };

  const describeIntervalSummary = (cfg: IntervalConfig): string => {
    const parts: string[] = [];
    if (cfg.rounds > 1) parts.push(`${cfg.rounds} rounds`);
    if (cfg.recurringEnabled) parts.push(`Every ${formatDuration(cfg.recurringSeconds).compact}`);
    if (cfg.halfwayEnabled) parts.push('Halfway');
    const activeCps = cfg.checkpoints.filter((c) => c.enabled).length;
    if (activeCps > 0) parts.push(`${activeCps} checkpoint${activeCps > 1 ? 's' : ''}`);
    return parts.join(' · ') || 'No interval alerts';
  };

  return (
    <div className="divide-y divide-slate-200 dark:divide-white/[0.07]">
      {/* Quick Durations */}
      <section className="py-4 first:pt-1">
        <div className="flex items-center gap-2 mb-3">
          <Clock className="w-4 h-4 text-amber-500 shrink-0" />
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Quick Timers
          </h3>
        </div>
        <div className="grid grid-cols-4 gap-2">
          {STANDARD_DURATIONS.map((item) => {
            const isSelected = activeDurationSeconds === item.sec;
            return (
              <button
                key={item.sec}
                type="button"
                onClick={() => {
                  onHapticTap();
                  onQuickDuration(item.sec);
                }}
                className={`min-h-[44px] rounded-xl text-xs font-semibold transition-all active:scale-[0.97] cursor-pointer whitespace-nowrap ${
                  isSelected
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-slate-100 dark:bg-[#191D26] text-slate-700 dark:text-slate-200 hover:bg-slate-200/80 dark:hover:bg-white/[0.08]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* Save Current Configuration */}
      <section className="py-4">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-1">
          Save Current Setup
        </h3>
        <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">
          {formatDuration(activeDurationSeconds).compact} · {describeIntervalSummary(activeIntervalConfig)}
        </p>

        <form onSubmit={handleSave} className="flex items-center gap-2">
          <input
            type="text"
            placeholder="Preset name (e.g. HIIT 4x2m)"
            maxLength={32}
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="flex-1 min-w-0 h-11 rounded-xl bg-slate-100 dark:bg-[#191D26] border border-slate-200/80 dark:border-white/[0.06] px-3 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-amber-500/60"
          />
          <button
            type="submit"
            disabled={!name.trim()}
            className="h-11 px-4 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-950 disabled:opacity-40 text-xs font-semibold flex items-center gap-1.5 hover:opacity-90 active:scale-[0.97] transition-all cursor-pointer shrink-0 whitespace-nowrap"
          >
            <BookmarkPlus className="w-4 h-4" />
            <span>Save</span>
          </button>
        </form>
      </section>

      {/* Saved Presets List */}
      <section className="py-4 last:pb-1">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-2.5">
          Saved Presets
        </h3>

        {presets.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400 py-3">
            No saved presets yet. Save your timer and interval alerts above.
          </p>
        ) : (
          <ul className="space-y-1.5">
            {presets.map((preset) => (
              <li
                key={preset.id}
                className="flex items-center justify-between gap-2 rounded-xl bg-slate-100/80 dark:bg-[#191D26] px-3 py-2"
              >
                <button
                  type="button"
                  onClick={() => {
                    onHapticTap();
                    onSelectPreset(preset);
                  }}
                  className="flex-1 min-w-0 text-left py-1 cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {preset.name}
                    </span>
                    <span className="tabular-timer text-xs font-semibold text-amber-600 dark:text-amber-400 shrink-0">
                      {formatDuration(preset.durationSeconds).display}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                    {describeIntervalSummary(preset.intervalConfig)}
                  </p>
                </button>
                {preset.isCustom && (
                  <button
                    type="button"
                    onClick={() => {
                      onHapticTap();
                      onDeletePreset(preset.id);
                    }}
                    aria-label={`Delete preset ${preset.name}`}
                    className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
};
