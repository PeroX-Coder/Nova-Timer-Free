import React, { useState, useEffect } from 'react';
import { X, ChevronUp, ChevronDown, Check } from 'lucide-react';

interface TimeEditorModalProps {
  isOpen: boolean;
  initialSeconds: number;
  onClose: () => void;
  onApply: (seconds: number) => void;
  onHapticTap: () => void;
}

const QUICK_PICKS = [
  { label: '30s', sec: 30 },
  { label: '1m', sec: 60 },
  { label: '3m', sec: 180 },
  { label: '5m', sec: 300 },
  { label: '10m', sec: 600 },
  { label: '15m', sec: 900 },
  { label: '25m', sec: 1500 },
  { label: '45m', sec: 2700 },
];

export const TimeEditorModal: React.FC<TimeEditorModalProps> = ({
  isOpen,
  initialSeconds,
  onClose,
  onApply,
  onHapticTap,
}) => {
  const [hours, setHours] = useState(0);
  const [minutes, setMinutes] = useState(5);
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    if (isOpen) {
      const clamped = Math.max(1, initialSeconds);
      setHours(Math.floor(clamped / 3600));
      setMinutes(Math.floor((clamped % 3600) / 60));
      setSeconds(clamped % 60);
    }
  }, [isOpen, initialSeconds]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const totalSeconds = hours * 3600 + minutes * 60 + seconds;

  const stepUnit = (unit: 'h' | 'm' | 's', delta: number) => {
    onHapticTap();
    if (unit === 'h') {
      setHours((h) => (h + delta + 24) % 24);
    } else if (unit === 'm') {
      setMinutes((m) => (m + delta + 60) % 60);
    } else {
      setSeconds((s) => (s + delta + 60) % 60);
    }
  };

  const handleApply = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const validSeconds = Math.max(1, totalSeconds);
    onHapticTap();
    onApply(validSeconds);
    onClose();
  };

  const handleQuickPick = (sec: number) => {
    onHapticTap();
    onApply(sec);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm animate-[fadeIn_150ms_ease-out]"
      role="dialog"
      aria-modal="true"
      aria-label="Set timer duration"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md bg-white dark:bg-[#13161D] border-t sm:border border-slate-200 dark:border-white/[0.08] rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 shadow-2xl pb-safe"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile grab handle */}
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-slate-300 dark:bg-white/15 sm:hidden" />

        <div className="flex items-center justify-between mb-5">
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
            Set Duration
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close duration editor"
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleApply}>
          {/* Precision 3-column stepper */}
          <div className="grid grid-cols-3 gap-3 mb-6">
            {[
              { label: 'Hours', value: hours, unit: 'h' as const, max: 23, setter: setHours },
              { label: 'Minutes', value: minutes, unit: 'm' as const, max: 59, setter: setMinutes },
              { label: 'Seconds', value: seconds, unit: 's' as const, max: 59, setter: setSeconds },
            ].map((item) => (
              <div
                key={item.unit}
                className="flex flex-col items-center rounded-2xl bg-slate-100/80 dark:bg-[#191D26] border border-slate-200/70 dark:border-white/[0.06] p-2.5"
              >
                <button
                  type="button"
                  onClick={() => stepUnit(item.unit, 1)}
                  aria-label={`Increase ${item.label}`}
                  className="w-full min-h-[44px] flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-white/[0.07] active:scale-95 transition-all"
                >
                  <ChevronUp className="w-5 h-5" />
                </button>

                <input
                  type="number"
                  min={0}
                  max={item.max}
                  aria-label={item.label}
                  value={String(item.value).padStart(2, '0')}
                  onChange={(e) => {
                    const parsed = parseInt(e.target.value, 10);
                    if (Number.isNaN(parsed)) {
                      item.setter(0);
                    } else {
                      item.setter(Math.max(0, Math.min(item.max, parsed)));
                    }
                  }}
                  className="tabular-timer w-full bg-transparent text-center text-3xl font-semibold text-slate-900 dark:text-slate-50 py-1 focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                />

                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                  {item.label}
                </span>

                <button
                  type="button"
                  onClick={() => stepUnit(item.unit, -1)}
                  aria-label={`Decrease ${item.label}`}
                  className="w-full min-h-[44px] flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-white/[0.07] active:scale-95 transition-all"
                >
                  <ChevronDown className="w-5 h-5" />
                </button>
              </div>
            ))}
          </div>

          {/* Quick-tap durations */}
          <div className="mb-6">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2.5">
              Quick durations
            </p>
            <div className="grid grid-cols-4 gap-2">
              {QUICK_PICKS.map((pick) => (
                <button
                  key={pick.label}
                  type="button"
                  onClick={() => handleQuickPick(pick.sec)}
                  className="min-h-[44px] rounded-xl border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#191D26] text-sm font-medium text-slate-700 dark:text-slate-200 hover:border-amber-500/60 hover:text-amber-600 dark:hover:text-amber-400 active:scale-[0.97] transition-all whitespace-nowrap"
                >
                  {pick.label}
                </button>
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={totalSeconds <= 0}
            className="w-full min-h-[48px] rounded-2xl bg-amber-500 hover:bg-amber-600 disabled:opacity-40 disabled:pointer-events-none text-slate-950 font-semibold text-sm flex items-center justify-center gap-2 active:scale-[0.98] transition-all cursor-pointer"
          >
            <Check className="w-4 h-4" />
            <span>Apply Duration</span>
          </button>
        </form>
      </div>
    </div>
  );
};
