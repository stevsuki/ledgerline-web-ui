/** Finding the sheet of paper in a photo, and laying it flat. Pure arithmetic on grey pixels. */

export type Grey = {
  readonly data: Uint8ClampedArray;
  readonly width: number;
  readonly height: number;
};

export type Point = { readonly x: number; readonly y: number };
/** Clockwise from the top left. */
export type Quad = readonly [Point, Point, Point, Point];

const LEVELS = 256;
const CORNERS = 4;

/** Under this share of the photo it is a stray highlight; over it, the photo is already cropped. */
const MIN_SHARE = 0.1;
const MAX_SHARE = 0.93;
/** How much of its own outline, and of the four-sided shape around it, real paper fills. */
const MIN_SOLIDITY = 0.75;
const MIN_SQUARENESS = 0.85;
/** How far outside the photo a corner may be worked out to lie. */
const OVERSHOOT = 0.05;
/** Corners of a sheet seen at an angle stay near square; the edge of a shadow does not. */
const MAX_CORNER_COSINE = 0.42;
/** An edge of paper is a step: this much lighter inside than out, this few pixels apart. */
const EDGE_STEP = 1.12;
const EDGE_REACH = 3;
const EDGE_SAMPLES = 40;
/** How much of every side must show that step. */
const MIN_EDGE = 0.75;
/** Levels tried as the line between paper and background. */
const FIRST_LEVEL = 32;
const LAST_LEVEL = 240;
const LEVEL_STEP = 8;
/** Trimmed off each side, so no sliver of the table is left to be read as a letter. */
const TRIM = 0.012;

/** The pixel indexes of the largest connected light area. */
function largestLightArea(grey: Grey, level: number): readonly number[] {
  const { data, width, height } = grey;
  const seen = new Uint8Array(data.length);
  let largest: number[] = [];
  for (let start = 0; start < data.length; start += 1) {
    if (seen[start] || data[start] <= level) continue;
    const area = [start];
    seen[start] = 1;
    const visit = (next: number) => {
      if (!seen[next] && data[next] > level) {
        seen[next] = 1;
        area.push(next);
      }
    };
    for (let at = 0; at < area.length; at += 1) {
      const pixel = area[at];
      const x = pixel % width;
      if (x > 0) visit(pixel - 1);
      if (x < width - 1) visit(pixel + 1);
      if (pixel >= width) visit(pixel - width);
      if (pixel < width * (height - 1)) visit(pixel + width);
    }
    if (area.length > largest.length) largest = area;
  }
  return largest;
}

function cross(a: Point, b: Point, c: Point): number {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
}

function halfHull(points: readonly Point[]): Point[] {
  const hull: Point[] = [];
  for (const point of points) {
    while (hull.length > 1 && cross(hull[hull.length - 2], hull[hull.length - 1], point) <= 0) {
      hull.pop();
    }
    hull.push(point);
  }
  hull.pop();
  return hull;
}

/** Clockwise on a screen, where y runs down. */
function hullOf(area: readonly number[], width: number): Point[] {
  // Only the ends of each row can be on the outline.
  const ends = new Map<number, { left: number; right: number }>();
  for (const pixel of area) {
    const x = pixel % width;
    const y = (pixel - x) / width;
    const row = ends.get(y);
    if (row) {
      row.left = Math.min(row.left, x);
      row.right = Math.max(row.right, x);
    } else {
      ends.set(y, { left: x, right: x });
    }
  }
  const points = [...ends]
    .flatMap(([y, { left, right }]) => [{ x: left, y }, { x: right, y }])
    .sort((a, b) => a.x - b.x || a.y - b.y);
  return [...halfHull(points), ...halfHull([...points].reverse())];
}

function areaOf(polygon: readonly Point[]): number {
  return (
    Math.abs(
      polygon.reduce((sum, point, index) => {
        const next = polygon[(index + 1) % polygon.length];
        return sum + point.x * next.y - next.x * point.y;
      }, 0),
    ) / 2
  );
}

/** Where a→b, carried on past b, meets d→c carried on past c. */
function meeting(a: Point, b: Point, c: Point, d: Point): Point | null {
  const first = { x: b.x - a.x, y: b.y - a.y };
  const second = { x: c.x - d.x, y: c.y - d.y };
  const turn = first.x * second.y - first.y * second.x;
  if (Math.abs(turn) < 1e-9) return null;
  const along = ((c.x - b.x) * second.y - (c.y - b.y) * second.x) / turn;
  const back = ((c.x - b.x) * first.y - (c.y - b.y) * first.x) / turn;
  return along >= 0 && back >= 0
    ? { x: b.x + first.x * along, y: b.y + first.y * along }
    : null;
}

/** Drops the side that costs least until four are left, so no printed edge is cut off. */
function fourSided(hull: readonly Point[]): readonly Point[] | null {
  let polygon = [...hull];
  while (polygon.length > CORNERS) {
    const count = polygon.length;
    let cheapest: { readonly index: number; readonly corner: Point; readonly cost: number } | null = null;
    for (let index = 0; index < count; index += 1) {
      const b = polygon[index];
      const c = polygon[(index + 1) % count];
      const corner = meeting(polygon[(index + count - 1) % count], b, c, polygon[(index + 2) % count]);
      if (!corner) continue;
      const cost = Math.abs(cross(b, corner, c)) / 2;
      if (!cheapest || cost < cheapest.cost) cheapest = { index, corner, cost };
    }
    if (!cheapest) return null;
    const { index, corner } = cheapest;
    const dropped = (index + 1) % count;
    polygon = polygon
      .map((point, at) => (at === index ? corner : point))
      .filter((_, at) => at !== dropped);
  }
  return polygon.length === CORNERS ? polygon : null;
}

/** Light that runs off two neighbouring edges of the photo is a table or a wall, not a sheet. */
function fillsACorner(hull: readonly Point[], width: number, height: number): boolean {
  const touchesSide = hull.some(({ x }) => x === 0 || x === width - 1);
  const touchesEnd = hull.some(({ y }) => y === 0 || y === height - 1);
  return touchesSide && touchesEnd;
}

function isNearSquare(corners: readonly Point[]): boolean {
  return corners.every((corner, index) => {
    const before = corners[(index + CORNERS - 1) % CORNERS];
    const after = corners[(index + 1) % CORNERS];
    const dot =
      (before.x - corner.x) * (after.x - corner.x) + (before.y - corner.y) * (after.y - corner.y);
    const lengths = distance(before, corner) * distance(after, corner);
    return lengths > 0 && Math.abs(dot / lengths) <= MAX_CORNER_COSINE;
  });
}

/** The share of the weakest side that is a sharp step from paper to background. */
function edgeSupport({ data, width, height }: Grey, corners: readonly Point[]): number {
  const pixelAt = (x: number, y: number): number | null => {
    const column = Math.round(x);
    const row = Math.round(y);
    return column >= 0 && row >= 0 && column < width && row < height
      ? data[row * width + column]
      : null;
  };
  const sides = corners.map((from, index) => {
    const to = corners[(index + 1) % CORNERS];
    const length = distance(from, to);
    // Corners run clockwise, so the paper is always on this hand.
    const inward = { x: -(to.y - from.y) / length, y: (to.x - from.x) / length };
    let sharp = 0;
    for (let sample = 0; sample < EDGE_SAMPLES; sample += 1) {
      const along = (sample + 0.5) / EDGE_SAMPLES;
      const x = from.x + (to.x - from.x) * along;
      const y = from.y + (to.y - from.y) * along;
      const inside = pixelAt(x + inward.x * EDGE_REACH, y + inward.y * EDGE_REACH);
      const outside = pixelAt(x - inward.x * EDGE_REACH, y - inward.y * EDGE_REACH);
      // A side the photo itself cuts off has no outside to compare with.
      if (inside !== null && (outside === null || inside > outside * EDGE_STEP)) sharp += 1;
    }
    return sharp / EDGE_SAMPLES;
  });
  return Math.min(...sides);
}

type Sheet = { readonly corners: readonly Point[]; readonly score: number };

function sheetAt(grey: Grey, level: number): Sheet | null {
  const { width, height } = grey;
  const area = largestLightArea(grey, level);
  const share = area.length / (width * height);
  if (share < MIN_SHARE || share > MAX_SHARE) return null;

  const hull = hullOf(area, width);
  if (fillsACorner(hull, width, height)) return null;
  const corners = fourSided(hull);
  if (!corners) return null;

  const hullArea = areaOf(hull);
  const solidity = area.length / hullArea;
  const squareness = hullArea / areaOf(corners);
  const isInside = corners.every(
    ({ x, y }) =>
      x >= -width * OVERSHOOT &&
      x <= width * (1 + OVERSHOOT) &&
      y >= -height * OVERSHOOT &&
      y <= height * (1 + OVERSHOOT),
  );
  const support = edgeSupport(grey, corners);
  return isInside &&
    support >= MIN_EDGE &&
    solidity >= MIN_SOLIDITY &&
    squareness >= MIN_SQUARENESS &&
    isNearSquare(corners)
    ? { corners, score: hullArea * support * squareness ** 4 }
    : null;
}

/** Clockwise from the top left, and a touch smaller. */
function trimmed(corners: readonly Point[]): Quad {
  const sums = corners.map(({ x, y }) => x + y);
  const first = sums.indexOf(Math.min(...sums));
  const at = (offset: number): Point => {
    const corner = corners[(first + offset) % CORNERS];
    const across = corners[(first + offset + 2) % CORNERS];
    return {
      x: corner.x + (across.x - corner.x) * TRIM,
      y: corner.y + (across.y - corner.y) * TRIM,
    };
  };
  return [at(0), at(1), at(2), at(3)];
}

/**
 * `null` when no sheet stands out: white on white, or a photo that is all receipt.
 *
 * One level cannot do it: under a shadow, the paper's dark half falls on the
 * background's side and the crop would take the total with it. So many are
 * tried, and the largest area shaped like a sheet, with a sharp edge all round, wins.
 */
export function findPaper(grey: Grey): Quad | null {
  let best: Sheet | null = null;
  for (let level = FIRST_LEVEL; level <= LAST_LEVEL; level += LEVEL_STEP) {
    const sheet = sheetAt(grey, level);
    if (sheet && (!best || sheet.score > best.score)) best = sheet;
  }
  return best && trimmed(best.corners);
}

function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** The sheet seen from straight above. */
export function flatten(source: Grey, [tl, tr, br, bl]: Quad): Grey {
  const width = Math.max(1, Math.round(Math.max(distance(tl, tr), distance(bl, br))));
  const height = Math.max(1, Math.round(Math.max(distance(tl, bl), distance(tr, br))));

  // The projective map from the unit square onto the four corners.
  const dx1 = tr.x - br.x;
  const dx2 = bl.x - br.x;
  const dx3 = tl.x - tr.x + br.x - bl.x;
  const dy1 = tr.y - br.y;
  const dy2 = bl.y - br.y;
  const dy3 = tl.y - tr.y + br.y - bl.y;
  const scale = dx1 * dy2 - dx2 * dy1;
  const g = (dx3 * dy2 - dx2 * dy3) / scale;
  const h = (dx1 * dy3 - dx3 * dy1) / scale;
  const a = tr.x - tl.x + g * tr.x;
  const b = bl.x - tl.x + h * bl.x;
  const d = tr.y - tl.y + g * tr.y;
  const e = bl.y - tl.y + h * bl.y;

  const data = new Uint8ClampedArray(width * height);
  const maxX = source.width - 1;
  const maxY = source.height - 1;
  for (let row = 0; row < height; row += 1) {
    const v = (row + 0.5) / height;
    for (let column = 0; column < width; column += 1) {
      const u = (column + 0.5) / width;
      const depth = g * u + h * v + 1;
      const x = Math.min(maxX, Math.max(0, (a * u + b * v + tl.x) / depth));
      const y = Math.min(maxY, Math.max(0, (d * u + e * v + tl.y) / depth));
      const left = Math.floor(x);
      const top = Math.floor(y);
      const right = Math.min(maxX, left + 1);
      const under = Math.min(maxY, top + 1) * source.width;
      const over = top * source.width;
      const fx = x - left;
      const fy = y - top;
      data[row * width + column] =
        (source.data[over + left] * (1 - fx) + source.data[over + right] * fx) * (1 - fy) +
        (source.data[under + left] * (1 - fx) + source.data[under + right] * fx) * fy;
    }
  }
  return { data, width, height };
}

/* ── whitening ─────────────────────────────────────────────────────────── */

/** Cells across the shorter side when the light falling on the paper is measured. */
const CELLS = 24;
const MIN_CELL = 12;
const PAPER_PERCENTILE = 0.85;
/** Cells looked at each way, so a solid black logo is measured against the paper beside it. */
const REACH = 3;
/** Shares of the paper's own brightness that come out white, and at the darkest, black. */
const WHITE_AT = 0.9;
const DARKEST_BLACK_AT = 0.2;
const PALEST_BLACK_AT = 0.65;
const INK_SHARE = 0.02;

function percentileOf(histogram: Uint32Array, share: number): number {
  const total = histogram.reduce((sum, count) => sum + count, 0);
  let seen = 0;
  for (let level = 0; level < histogram.length; level += 1) {
    seen += histogram[level];
    if (seen >= total * share) return level;
  }
  return histogram.length - 1;
}

/** How bright bare paper is, cell by cell: shadows and folds included, print left out. */
function paperLight(grey: Grey, cell: number): Grey {
  const width = Math.ceil(grey.width / cell);
  const height = Math.ceil(grey.height / cell);
  const raw = new Uint8ClampedArray(width * height);
  for (let cy = 0; cy < height; cy += 1) {
    for (let cx = 0; cx < width; cx += 1) {
      const histogram = new Uint32Array(LEVELS);
      for (let y = cy * cell; y < Math.min(grey.height, (cy + 1) * cell); y += 1) {
        for (let x = cx * cell; x < Math.min(grey.width, (cx + 1) * cell); x += 1) {
          histogram[grey.data[y * grey.width + x]] += 1;
        }
      }
      raw[cy * width + cx] = percentileOf(histogram, PAPER_PERCENTILE);
    }
  }

  // The median of the neighbours that are not much darker than the brightest of them.
  const data = new Uint8ClampedArray(raw.length);
  for (let cy = 0; cy < height; cy += 1) {
    for (let cx = 0; cx < width; cx += 1) {
      const near: number[] = [];
      for (let y = Math.max(0, cy - REACH); y <= Math.min(height - 1, cy + REACH); y += 1) {
        for (let x = Math.max(0, cx - REACH); x <= Math.min(width - 1, cx + REACH); x += 1) {
          near.push(raw[y * width + x]);
        }
      }
      const brightest = Math.max(...near);
      const own = raw[cy * width + cx];
      const paper = near.filter((value) => value > brightest * 0.6).sort((a, b) => a - b);
      data[cy * width + cx] = own > brightest * 0.6 ? own : paper[paper.length >> 1];
    }
  }
  return { data, width, height };
}

/** Even white paper and dark ink, the way a flatbed scanner would return it. */
export function whiten(grey: Grey): Grey {
  const { width, height } = grey;
  const cell = Math.max(MIN_CELL, Math.round(Math.min(width, height) / CELLS));
  const light = paperLight(grey, cell);

  const ratio = new Float32Array(grey.data.length);
  const histogram = new Uint32Array(LEVELS);
  for (let y = 0; y < height; y += 1) {
    const cy = Math.min(light.height - 1, Math.max(0, (y + 0.5) / cell - 0.5));
    const top = Math.floor(cy);
    const over = top * light.width;
    const under = Math.min(light.height - 1, top + 1) * light.width;
    const fy = cy - top;
    for (let x = 0; x < width; x += 1) {
      const cx = Math.min(light.width - 1, Math.max(0, (x + 0.5) / cell - 0.5));
      const left = Math.floor(cx);
      const right = Math.min(light.width - 1, left + 1);
      const fx = cx - left;
      const paper =
        (light.data[over + left] * (1 - fx) + light.data[over + right] * fx) * (1 - fy) +
        (light.data[under + left] * (1 - fx) + light.data[under + right] * fx) * fy;
      const share = Math.min(1, grey.data[y * width + x] / Math.max(1, paper));
      ratio[y * width + x] = share;
      histogram[Math.round(share * (LEVELS - 1))] += 1;
    }
  }

  // Faded thermal ink is pulled down to black; ink that is already dark is left where it is.
  const ink = percentileOf(histogram, INK_SHARE) / (LEVELS - 1);
  const black = Math.min(PALEST_BLACK_AT, Math.max(DARKEST_BLACK_AT, ink));
  const data = new Uint8ClampedArray(ratio.length);
  for (let at = 0; at < ratio.length; at += 1) {
    data[at] = ((ratio[at] - black) / (WHITE_AT - black)) * (LEVELS - 1);
  }
  return { data, width, height };
}
