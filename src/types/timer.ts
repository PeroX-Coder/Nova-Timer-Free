export type TimerStatus = 'idle' | 'running' | 'paused' | 'completed';

export type SoundTone = 'bell' | 'pulse' | 'double' | 'bowl' | 'wood';

export interface IntervalCheckpoint {
  id: string;
  /** Seconds remaining when alert fires (or elapsed if type === 'elapsed') */
  seconds: number;
  mode: 'remaining' | 'elapsed';
  label: string;
  enabled: boolean;
}

export interface IntervalConfig {
  /** Recurring chime every N seconds (0 = disabled) */
  recurringEnabled: boolean;
  recurringSeconds: number;
  /** Alert at exact 50% halfway mark */
  halfwayEnabled: boolean;
  /** Custom user-defined checkpoints */
  checkpoints: IntervalCheckpoint[];
  /** Multi-round auto-repeat count (1 = single run, >1 = repeat rounds) */
  rounds: number;
  /** Optional rest duration between rounds in seconds (0 = immediate next round) */
  restSeconds: number;
}

export interface TimerPreset {
  id: string;
  name: string;
  durationSeconds: number;
  intervalConfig: IntervalConfig;
  isCustom?: boolean;
}

export interface AlertToast {
  id: string;
  message: string;
  kind: 'interval' | 'checkpoint' | 'round' | 'complete';
  timestamp: number;
}
