/** Joins class names, skipping the empty ones: `cx('btn', active && 'on')`. */
export function cx(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(' ');
}
