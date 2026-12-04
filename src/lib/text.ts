/** "1 item", "3 items". */
export function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

/** "Just now", "4 min ago", "2 hours ago". */
export function timeAgo(timestamp: number): string {
  const seconds = Math.round((Date.now() - timestamp) / 1000);
  if (seconds < 45) return 'Just now';
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  return `${hours} ${hours === 1 ? 'hour ago' : 'hours ago'}`;
}

/** Locale-aware, case-insensitive name comparison used everywhere items are sorted. */
export function byName(a: string, b: string): number {
  return a.localeCompare(b, undefined, { sensitivity: 'base' });
}

/** Trims and collapses runs of whitespace (folder names). */
export function cleanName(value: string): string {
  return value.trim().replace(/\s+/g, ' ');
}

/** A readable one-line description of anything thrown or logged. */
export function describe(value: unknown): string {
  if (value instanceof Error) {
    const code = (value as Error & { code?: string }).code;
    return (code ? `${code}: ` : '') + value.message;
  }
  if (typeof value === 'string') return value;
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

/** The Firebase error code of a thrown value, if it has one. */
export function errorCode(value: unknown): string | undefined {
  return (value as { code?: string } | null)?.code;
}
