/**
 * Curves for the line charts, as SVG path data.
 *
 * The spline is monotone (Fritsch–Carlson): between two periods it never rises
 * above the higher one or dips under the lower. A plain smoothing spline does
 * both, and would draw money that was never earned just to look soft.
 */

export type PlotPoint = { readonly x: number; readonly y: number };

const PRECISION = 2;
/** A cubic's handles sit a third of the way to the next point. */
const HANDLE = 3;
/** Past this the tangent overshoots; the method scales it back onto the circle. */
const MONOTONE_LIMIT = 3;

function round(value: number): string {
  return value.toFixed(PRECISION);
}

function slopesOf(points: readonly PlotPoint[]): readonly number[] {
  return points.slice(1).map((point, index) => {
    const previous = points[index];
    const run = point.x - previous.x;
    return run === 0 ? 0 : (point.y - previous.y) / run;
  });
}

/** The tangent at a point between two slopes: flat where the line turns. */
function tangentBetween(before: number, after: number): number {
  return before * after <= 0 ? 0 : (before + after) / 2;
}

function tangentsOf(slopes: readonly number[]): readonly number[] {
  const tangents = [
    slopes[0],
    ...slopes.slice(1).map((slope, index) => tangentBetween(slopes[index], slope)),
    slopes[slopes.length - 1],
  ];

  slopes.forEach((slope, index) => {
    if (slope === 0) {
      tangents[index] = 0;
      tangents[index + 1] = 0;
      return;
    }
    const reach = Math.hypot(tangents[index] / slope, tangents[index + 1] / slope);
    if (reach > MONOTONE_LIMIT) {
      const scale = MONOTONE_LIMIT / reach;
      tangents[index] *= scale;
      tangents[index + 1] *= scale;
    }
  });
  return tangents;
}

/** A smooth line through every point, in order. "" when there is none. */
export function smoothPath(points: readonly PlotPoint[]): string {
  const [first, ...rest] = points;
  if (!first) {
    return "";
  }
  const start = `M${round(first.x)} ${round(first.y)}`;
  if (rest.length === 0) {
    return start;
  }

  const tangents = tangentsOf(slopesOf(points));
  const curves = rest.map((point, index) => {
    const from = points[index];
    const reach = (point.x - from.x) / HANDLE;
    return [
      `C${round(from.x + reach)} ${round(from.y + tangents[index] * reach)}`,
      `${round(point.x - reach)} ${round(point.y - tangents[index + 1] * reach)}`,
      `${round(point.x)} ${round(point.y)}`,
    ].join(" ");
  });
  return start + curves.join("");
}

/** The same line closed down to a floor, for the wash under it. */
export function smoothAreaPath(points: readonly PlotPoint[], floor: number): string {
  const first = points[0];
  const last = points[points.length - 1];
  if (!first || !last) {
    return "";
  }
  return `${smoothPath(points)}L${round(last.x)} ${round(floor)}L${round(first.x)} ${round(floor)}Z`;
}
