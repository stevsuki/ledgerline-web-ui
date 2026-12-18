/** Round numbers for a chart's axis. */

/** The steps a reader counts in without thinking, per power of ten. */
const ROUND_STEPS = [1, 2, 2.5, 5, 10] as const;
const LARGEST_STEP = 10;
/** How many gridlines a panel this tall can carry and stay quiet. */
const WANTED_STEPS = 4;

/**
 * Zero up to the first round number at or past the peak, evenly spaced. The
 * last tick is the top of the scale, so no mark is ever drawn past it.
 */
export function roundTicks(peak: number): readonly number[] {
  if (peak <= 0) {
    return [0];
  }
  const rough = peak / WANTED_STEPS;
  const magnitude = 10 ** Math.floor(Math.log10(rough));
  const factor =
    ROUND_STEPS.find((step) => step * magnitude >= rough) ?? LARGEST_STEP;
  const step = factor * magnitude;
  const count = Math.ceil(peak / step);
  return Array.from({ length: count + 1 }, (_, index) => index * step);
}

/** The same round steps over a range that may reach below zero. Zero is always one. */
export function roundTicksAcross(low: number, high: number): readonly number[] {
  const top = roundTicks(Math.max(high, 0));
  const bottom = roundTicks(Math.max(-low, 0));
  const step = Math.max(top[1] ?? 0, bottom[1] ?? 0);
  if (step === 0) {
    return [0];
  }
  const below = Math.ceil(Math.max(-low, 0) / step);
  const above = Math.ceil(Math.max(high, 0) / step);
  return Array.from(
    { length: below + above + 1 },
    (_, index) => (index - below) * step,
  );
}

/** The top of the scale those ticks draw. */
export function topOf(ticks: readonly number[]): number {
  return ticks[ticks.length - 1] ?? 0;
}
