import type { SoundTone } from '../types/timer';

let audioCtx: AudioContext | null = null;
let alarmRepeatTimer: number | null = null;
const activeAudioElements = new Set<HTMLAudioElement>();
const wavCache = new Map<string, string>();

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  try {
    if (!audioCtx) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (Ctx) {
        audioCtx = new Ctx();
      }
    }
    return audioCtx;
  } catch {
    return null;
  }
}

/** Generate a clean PCM WAV Data URL fallback for environments where Web Audio is suspended/blocked */
function buildToneWavDataUrl(freqs: number[], noteDurationSec = 0.22): string {
  const key = `${freqs.join(',')}-${noteDurationSec}`;
  const cached = wavCache.get(key);
  if (cached) return cached;

  const sampleRate = 22050;
  const samplesPerNote = Math.floor(sampleRate * noteDurationSec);
  const totalSamples = samplesPerNote * freqs.length;
  const dataSize = totalSamples * 2;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let n = 0; n < freqs.length; n++) {
    const freq = freqs[n];
    for (let i = 0; i < samplesPerNote; i++) {
      const t = i / sampleRate;
      const env =
        Math.min(1, t / 0.012) * Math.exp(-3.8 * (t / noteDurationSec));
      const sample =
        (Math.sin(2 * Math.PI * freq * t) * 0.75 +
          Math.sin(2 * Math.PI * freq * 2 * t) * 0.25) *
        env;
      const clamped = Math.max(-1, Math.min(1, sample));
      view.setInt16(offset, clamped * 0x7fff, true);
      offset += 2;
    }
  }

  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  const url = `data:audio/wav;base64,${btoa(binary)}`;
  wavCache.set(key, url);
  return url;
}

function playFallbackWav(freqs: number[], durationPerNote: number, volume: number): void {
  if (typeof Audio === 'undefined') return;
  try {
    const url = buildToneWavDataUrl(freqs, durationPerNote);
    const el = new Audio(url);
    el.volume = Math.max(0.05, Math.min(1, volume));
    activeAudioElements.add(el);
    el.addEventListener('ended', () => activeAudioElements.delete(el), { once: true });
    el.addEventListener('error', () => activeAudioElements.delete(el), { once: true });
    el.play().catch(() => {
      activeAudioElements.delete(el);
    });
  } catch {
    // Ignore HTMLAudio playback errors
  }
}

export function unlockAudio(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    // Silent 1-sample buffer unlocks Web Audio on iOS/Chrome iframes during user gesture
    const buffer = ctx.createBuffer(1, 1, 22050);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    source.start(0);
  } catch {
    // Ignore audio unlock errors
  }
}

export function playTactileTick(volume = 0.35): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
      return;
    }
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(980, now);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.02);

    gain.gain.setValueAtTime(Math.max(0.02, volume * 0.16), now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.024);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.03);
  } catch {
    // Ignore audio context errors
  }
}

function getToneSpec(
  tone: SoundTone,
  kind: 'interval' | 'complete'
): { notes: { freq: number; offset: number; dur: number; type: OscillatorType; gain: number }[]; wavFreqs: number[] } {
  if (kind === 'interval') {
    switch (tone) {
      case 'bell':
        return {
          notes: [
            { freq: 880, offset: 0, dur: 0.45, type: 'sine', gain: 0.65 },
            { freq: 1318.5, offset: 0.02, dur: 0.3, type: 'sine', gain: 0.3 },
          ],
          wavFreqs: [880],
        };
      case 'pulse':
        return {
          notes: [{ freq: 740, offset: 0, dur: 0.18, type: 'triangle', gain: 0.7 }],
          wavFreqs: [740],
        };
      case 'double':
        return {
          notes: [
            { freq: 784, offset: 0, dur: 0.16, type: 'sine', gain: 0.6 },
            { freq: 1046.5, offset: 0.14, dur: 0.25, type: 'sine', gain: 0.65 },
          ],
          wavFreqs: [784, 1046.5],
        };
      case 'bowl':
        return {
          notes: [
            { freq: 528, offset: 0, dur: 0.7, type: 'sine', gain: 0.65 },
            { freq: 1056, offset: 0, dur: 0.4, type: 'sine', gain: 0.2 },
          ],
          wavFreqs: [528],
        };
      case 'wood':
        return {
          notes: [
            { freq: 920, offset: 0, dur: 0.1, type: 'triangle', gain: 0.75 },
            { freq: 460, offset: 0.01, dur: 0.08, type: 'sine', gain: 0.35 },
          ],
          wavFreqs: [920],
        };
    }
  }

  switch (tone) {
    case 'bell':
      return {
        notes: [
          { freq: 784, offset: 0, dur: 0.5, type: 'sine', gain: 0.75 },
          { freq: 987.77, offset: 0.17, dur: 0.55, type: 'sine', gain: 0.75 },
          { freq: 1174.66, offset: 0.34, dur: 0.85, type: 'sine', gain: 0.85 },
        ],
        wavFreqs: [784, 987.77, 1174.66],
      };
    case 'pulse':
      return {
        notes: [
          { freq: 880, offset: 0, dur: 0.15, type: 'triangle', gain: 0.75 },
          { freq: 880, offset: 0.2, dur: 0.15, type: 'triangle', gain: 0.75 },
          { freq: 1174.66, offset: 0.4, dur: 0.42, type: 'triangle', gain: 0.85 },
        ],
        wavFreqs: [880, 880, 1174.66],
      };
    case 'double':
      return {
        notes: [
          { freq: 659.25, offset: 0, dur: 0.25, type: 'sine', gain: 0.7 },
          { freq: 880, offset: 0.16, dur: 0.35, type: 'sine', gain: 0.75 },
          { freq: 1318.5, offset: 0.34, dur: 0.75, type: 'sine', gain: 0.85 },
        ],
        wavFreqs: [659.25, 880, 1318.5],
      };
    case 'bowl':
      return {
        notes: [
          { freq: 432, offset: 0, dur: 1.25, type: 'sine', gain: 0.8 },
          { freq: 648, offset: 0.05, dur: 0.95, type: 'sine', gain: 0.4 },
          { freq: 864, offset: 0.1, dur: 0.8, type: 'sine', gain: 0.25 },
        ],
        wavFreqs: [432, 648],
      };
    case 'wood':
      return {
        notes: [
          { freq: 880, offset: 0, dur: 0.12, type: 'triangle', gain: 0.8 },
          { freq: 1046.5, offset: 0.15, dur: 0.12, type: 'triangle', gain: 0.8 },
          { freq: 1318.5, offset: 0.3, dur: 0.25, type: 'triangle', gain: 0.85 },
        ],
        wavFreqs: [880, 1046.5, 1318.5],
      };
  }
}

export async function playAlertTone(
  tone: SoundTone,
  kind: 'interval' | 'complete',
  volume = 0.75
): Promise<void> {
  const effectiveVol = Math.max(0.08, Math.min(1, volume));
  const spec = getToneSpec(tone, kind);
  const ctx = getAudioContext();

  if (!ctx) {
    playFallbackWav(spec.wavFreqs, kind === 'complete' ? 0.26 : 0.2, effectiveVol);
    return;
  }

  try {
    if (ctx.state === 'suspended') {
      await Promise.race([
        ctx.resume(),
        new Promise<void>((resolve) => window.setTimeout(resolve, 150)),
      ]);
    }
    if (ctx.state !== 'running') {
      playFallbackWav(spec.wavFreqs, kind === 'complete' ? 0.26 : 0.2, effectiveVol);
      return;
    }

    const now = ctx.currentTime;
    for (const note of spec.notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = note.type;
      osc.frequency.setValueAtTime(note.freq, now + note.offset);

      gain.gain.setValueAtTime(0.0001, now + note.offset);
      gain.gain.linearRampToValueAtTime(note.gain * effectiveVol, now + note.offset + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + note.offset + note.dur);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + note.offset);
      osc.stop(now + note.offset + note.dur + 0.03);
    }
  } catch {
    playFallbackWav(spec.wavFreqs, kind === 'complete' ? 0.26 : 0.2, effectiveVol);
  }
}

/** Play repeating completion alarm up to 4 cycles until stopped */
export function startCompletionAlarm(tone: SoundTone, volume = 0.75): void {
  stopCompletionAlarm();
  void playAlertTone(tone, 'complete', volume);

  let count = 1;
  alarmRepeatTimer = window.setInterval(() => {
    if (count >= 4) {
      stopCompletionAlarm();
      return;
    }
    count += 1;
    void playAlertTone(tone, 'complete', volume);
  }, 1650);
}

export function stopCompletionAlarm(): void {
  if (alarmRepeatTimer !== null) {
    window.clearInterval(alarmRepeatTimer);
    alarmRepeatTimer = null;
  }
  activeAudioElements.forEach((el) => {
    try {
      el.pause();
      el.currentTime = 0;
    } catch {
      // Ignore
    }
  });
  activeAudioElements.clear();
}

export const SOUND_TONE_LABELS: Record<SoundTone, { name: string; detail: string }> = {
  bell: { name: 'Soft Bell', detail: 'Clear harmonic ring' },
  pulse: { name: 'Crisp Pulse', detail: 'Sharp minimal ping' },
  double: { name: 'Double Chime', detail: 'Ascending two-tone' },
  bowl: { name: 'Warm Bowl', detail: 'Deep resonant tone' },
  wood: { name: 'Woodblock', detail: 'Dry percussive tap' },
};
