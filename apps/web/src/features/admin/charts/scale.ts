/**
 * A round top for a value axis with four equal steps: 66,180 → 80,000 (steps of 20,000),
 * 90,000 → 100,000 (steps of 25,000). Steps are 1, 2, 2.5 or 5 times a power of ten.
 */
export function axisTop(largest: number, steps = 4): number {
  if (largest <= 0) return steps;
  const raw = largest / steps;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= raw) ?? 10 * power;
  return Math.max(step, 1) * steps;
}
