import React from 'react';
import type { IntervalConfig, TimerStatus } from '../types/timer';
import { formatMsPrecise } from '../utils/formatTime';

interface TimerDialProps {
  remainingMs: number;
  totalMs: number;
  status: TimerStatus;
  phase: 'work' | 'rest';
  currentRound: number;
  totalRounds: number;
  intervalConfig: IntervalConfig;
  pulseKey: number;
  zenMode: boolean;
  onEditTime: () => void;
}

export const TimerDial: React.FC<TimerDialProps> = ({
  remainingMs,
  totalMs,
  status,
  phase,
  currentRound,
  totalRounds,
  intervalConfig,
  pulseKey,
  zenMode,
  onEditTime,
}) => {
  const size = 340;
  const center = size / 2;
  const radius = 142;
  const circumference = 2 * Math.PI * radius;

  const progress = totalMs > 0 ? Math.max(0, Math.min(1, remainingMs / totalMs)) : 0;
  const strokeDashoffset = circumference * (1 - progress);

  const showTenths = status === 'running' && remainingMs > 0;
  const { main, sub, hasHours } = formatMsPrecise(remainingMs, showTenths);

  // Calculate expected finish clock time while running or idle
  const finishTimeLabel = React.useMemo(() => {
    if (status === 'completed' || remainingMs <= 0) return null;
    const target = new Date(Date.now() + remainingMs);
    return target.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  }, [status, remainingMs]);

  // Compute checkpoint marker angles along the arc (0 deg = 12 o'clock, clockwise)
  const markers = React.useMemo(() => {
    if (totalMs <= 0 || phase === 'rest') return [];
    const totalSec = totalMs / 1000;
    const list: { id: string; angleDeg: number; label: string }[] = [];

    if (intervalConfig.halfwayEnabled && totalSec >= 4) {
      list.push({ id: 'halfway', angleDeg: 180, label: 'Halfway' });
    }

    for (const cp of intervalConfig.checkpoints) {
      if (!cp.enabled || cp.seconds <= 0 || cp.seconds >= totalSec) continue;
      // Progress remaining at checkpoint
      const remainingAtCp = cp.mode === 'remaining' ? cp.seconds : totalSec - cp.seconds;
      const frac = Math.max(0.01, Math.min(0.99, remainingAtCp / totalSec));
      // Since remaining arc sweeps counter-clockwise back toward 0, checkpoint fraction sits at frac * 360
      list.push({
        id: cp.id,
        angleDeg: frac * 360,
        label: cp.label,
      });
    }

    return list;
  }, [totalMs, phase, intervalConfig.halfwayEnabled, intervalConfig.checkpoints]);

  const accentStroke =
    status === 'completed'
      ? 'stroke-emerald-500 dark:stroke-emerald-400'
      : phase === 'rest'
      ? 'stroke-sky-500 dark:stroke-sky-400'
      : status === 'paused'
      ? 'stroke-amber-500/70 dark:stroke-amber-400/70'
      : 'stroke-amber-500 dark:stroke-amber-400';

  const canEdit = status === 'idle' || status === 'paused' || status === 'completed';

  // 60 dial tick marks
  const ticks = React.useMemo(() => Array.from({ length: 60 }, (_, i) => i), []);

  return (
    <div
      className={`relative flex items-center justify-center select-none transition-transform duration-300 ${
        zenMode
          ? 'w-[min(84vw,420px)] h-[min(84vw,420px)]'
          : 'w-[min(76vw,310px)] h-[min(76vw,310px)] sm:w-[340px] sm:h-[340px] lg:w-[368px] lg:h-[368px]'
      }`}
    >
      {/* Interval / Complete pulse ring */}
      {pulseKey > 0 && (
        <div
          key={pulseKey}
          aria-hidden="true"
          className={`pointer-events-none absolute inset-3 rounded-full border-2 animate-[ping_0.75s_cubic-bezier(0.16,1,0.3,1)_1] opacity-0 ${
            status === 'completed'
              ? 'border-emerald-400/60'
              : phase === 'rest'
              ? 'border-sky-400/60'
              : 'border-amber-400/60'
          }`}
        />
      )}

      <svg
        viewBox={`0 0 ${size} ${size}`}
        className="w-full h-full -rotate-90 overflow-visible"
        role="img"
        aria-label={`Timer remaining ${main}`}
      >
        {/* Subtle outer bezel ticks */}
        <g className="opacity-60">
          {ticks.map((i) => {
            const angle = (i * 6 * Math.PI) / 180;
            const isMajor = i % 5 === 0;
            const rInner = isMajor ? radius - 17 : radius - 13;
            const rOuter = radius - 9;
            const x1 = center + rInner * Math.cos(angle);
            const y1 = center + rInner * Math.sin(angle);
            const x2 = center + rOuter * Math.cos(angle);
            const y2 = center + rOuter * Math.sin(angle);
            return (
              <line
                key={i}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                strokeWidth={isMajor ? 1.5 : 1}
                strokeLinecap="round"
                className={
                  isMajor
                    ? 'stroke-slate-400/60 dark:stroke-slate-500/70'
                    : 'stroke-slate-300/60 dark:stroke-slate-700/80'
                }
              />
            );
          })}
        </g>

        {/* Track circle */}
        <circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          strokeWidth={10}
          className="stroke-slate-200/90 dark:stroke-white/[0.07]"
        />

        {/* Curved Progress Arc */}
        <circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          strokeWidth={10}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          className={`${accentStroke} transition-[stroke] duration-200`}
        />

        {/* Checkpoint markers plotted along the ring */}
        {markers.map((marker) => {
          const rad = (marker.angleDeg * Math.PI) / 180;
          const mx = center + radius * Math.cos(rad);
          const my = center + radius * Math.sin(rad);
          const passed = progress * 360 < marker.angleDeg;
          return (
            <g key={marker.id}>
              <circle
                cx={mx}
                cy={my}
                r={4.5}
                className={`transition-colors duration-200 ${
                  passed
                    ? 'fill-slate-300 dark:fill-slate-600'
                    : 'fill-white dark:fill-[#0B0D11] stroke-amber-500 dark:stroke-amber-400'
                }`}
                strokeWidth={2}
              >
                <title>{marker.label}</title>
              </circle>
            </g>
          );
        })}
      </svg>

      {/* Center Display Content */}
      <div className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
        {/* Top quiet metadata: Round / Phase / Status */}
        <div className="mb-1.5 flex items-center gap-1.5 text-xs font-medium tracking-wide text-slate-500 dark:text-slate-400">
          {totalRounds > 1 ? (
            <>
              <span>
                Round {currentRound} of {totalRounds}
              </span>
              <span aria-hidden="true">·</span>
              <span className={phase === 'rest' ? 'text-sky-600 dark:text-sky-400' : ''}>
                {phase === 'rest' ? 'Rest' : 'Active'}
              </span>
            </>
          ) : (
            <span>
              {status === 'completed'
                ? 'Complete'
                : status === 'paused'
                ? 'Paused'
                : status === 'running'
                ? 'Running'
                : 'Ready'}
            </span>
          )}
        </div>

        {/* Main Curved Display Numerals */}
        <button
          type="button"
          onClick={canEdit ? onEditTime : undefined}
          disabled={!canEdit}
          title={canEdit ? 'Tap to set custom time' : undefined}
          className={`group relative flex items-baseline justify-center rounded-2xl px-3 py-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
            canEdit
              ? 'cursor-pointer hover:bg-slate-900/[0.04] dark:hover:bg-white/[0.04] active:scale-[0.98]'
              : 'cursor-default'
          }`}
        >
          <span
            className={`tabular-timer font-semibold tracking-tight leading-none transition-colors ${
              hasHours
                ? zenMode
                  ? 'text-[3rem] sm:text-[4rem]'
                  : 'text-[2.5rem] sm:text-[3.1rem]'
                : zenMode
                ? 'text-[4.25rem] sm:text-[5.25rem]'
                : 'text-[3.5rem] sm:text-[4.25rem]'
            } ${
              status === 'completed'
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-slate-900 dark:text-slate-50'
            }`}
          >
            {main}
          </span>
          {showTenths && (
            <span className="tabular-timer ml-0.5 text-xl sm:text-2xl font-medium text-slate-400 dark:text-slate-500">
              {sub}
            </span>
          )}
        </button>

        {/* Bottom quiet metadata: Finish time or edit hint */}
        <div className="mt-2 min-h-[20px] flex items-center justify-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
          {status === 'running' && finishTimeLabel ? (
            <span>Ends at {finishTimeLabel}</span>
          ) : canEdit ? (
            <button
              type="button"
              onClick={onEditTime}
              className="text-xs font-medium text-slate-500 hover:text-amber-600 dark:text-slate-400 dark:hover:text-amber-400 transition-colors py-1 px-2 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
            >
              Tap time to edit
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
};
