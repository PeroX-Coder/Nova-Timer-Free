export function formatDuration(totalSeconds: number): {
  hours: string;
  minutes: string;
  seconds: string;
  display: string;
  compact: string;
} {
  const clamped = Math.max(0, Math.ceil(totalSeconds));
  const hrs = Math.floor(clamped / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  const secs = clamped % 60;

  const hStr = String(hrs).padStart(2, '0');
  const mStr = String(mins).padStart(2, '0');
  const sStr = String(secs).padStart(2, '0');

  const display = hrs > 0 ? `${hStr}:${mStr}:${sStr}` : `${mStr}:${sStr}`;

  let compact = '';
  if (hrs > 0) compact += `${hrs}h `;
  if (mins > 0) compact += `${mins}m `;
  if (secs > 0 || compact === '') compact += `${secs}s`;

  return {
    hours: hStr,
    minutes: mStr,
    seconds: sStr,
    display,
    compact: compact.trim(),
  };
}

export function formatMsPrecise(
  ms: number,
  showTenths = false
): {
  main: string;
  sub: string;
  hasHours: boolean;
} {
  const clampedMs = Math.max(0, ms);
  // Use floor when tenths are visible (e.g. 299.9s => 04:59.9), ceil when whole seconds only
  const totalSeconds = showTenths
    ? Math.floor(clampedMs / 1000)
    : Math.ceil(clampedMs / 1000);

  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  const tenths = Math.floor((clampedMs % 1000) / 100);

  const mStr = String(mins).padStart(2, '0');
  const sStr = String(secs).padStart(2, '0');

  if (hrs > 0) {
    const hStr = String(hrs).padStart(2, '0');
    return {
      main: `${hStr}:${mStr}:${sStr}`,
      sub: `.${tenths}`,
      hasHours: true,
    };
  }

  return {
    main: `${mStr}:${sStr}`,
    sub: `.${tenths}`,
    hasHours: false,
  };
}
