import { outline } from "./square.ts";
import { label, type RGB } from "./color.ts";
type Point = { x: number; y: number; size: number };
const norm = Math.hypot;
// Segment smooth sticker interiors. Suppress boundary pixels before flood filling
// so that adjacent stickers don't merge through blurred seams.
let mask = new Uint8Array(0),
  queue = new Int32Array(0);
function regions(d: Uint8ClampedArray, w: number, h: number) {
  if (mask.length !== w * h) {
    mask = new Uint8Array(w * h);
    queue = new Int32Array(w * h);
  }

  for (let y = 2; y < h - 2; y++)
    for (let x = 2; x < w - 2; x++) {
      const i = y * w + x,
        k = i * 4;
      if (Math.max(d[k], d[k + 1], d[k + 2]) < 48) continue;
      let edge = 0;
      for (let j = k; j < k + 3; j++)
        edge = Math.max(
          edge,
          Math.abs(d[j - 8] - d[j + 8]),
          Math.abs(d[j - w * 8] - d[j + w * 8]),
        );
      if (edge < 34) mask[i] = 1;
    }
  const points: Point[] = [];
  for (let start = 0; start < mask.length; start++) {
    if (!mask[start]) continue;
    mask[start] = 0;
    queue[0] = start;
    let n = 1,
      sx = 0,
      sy = 0,
      xx = 0,
      yy = 0,
      xy = 0;
    for (let j = 0; j < n; j++) {
      const p = queue[j],
        x = p % w,
        y = (p - x) / w;
      sx += x;
      sy += y;
      xx += x * x;
      yy += y * y;
      xy += x * y;
      for (let k = 0; k < 4; k++) {
        const t = p + (k === 0 ? -1 : k === 1 ? 1 : k === 2 ? w : -w);
        if (mask[t]) {
          mask[t] = 0;
          queue[n++] = t;
        }
      }
    }
    if (n < 65 || n > w * h * 0.13) continue;
    const x = sx / n,
      y = sy / n,
      a = xx / n - x * x,
      b = yy / n - y * y,
      c = xy / n - x * y;
    if (a + b > n * 0.28 || norm(a - b, 2 * c) > 0.71 * (a + b)) continue;
    points.push({ x, y, size: Math.sqrt(n) + 4 });
  }
  return points.sort((a, b) => b.size - a.size).slice(0, 55);
}
// Least-squares projective map from a unit square to measured sticker centers.
function fit(matches: [number, number, Point][]) {
  const m = Array.from({ length: 8 }, () => Array<number>(9).fill(0));
  for (const [u, v, { x, y }] of matches) {
    for (const row of [
      [u, v, 1, 0, 0, 0, -u * x, -v * x, x],
      [0, 0, 0, u, v, 1, -u * y, -v * y, y],
    ])
      for (let i = 0; i < 8; i++)
        for (let j = 0; j < 9; j++) m[i][j] += row[i] * row[j];
  }
  for (let i = 0; i < 8; i++) {
    const scale = m[i][i];
    if (Math.abs(scale) < 1e-7) return;
    for (let j = i; j <= 8; j++) m[i][j] /= scale;
    for (let k = 0; k < 8; k++)
      if (k !== i) {
        const r = m[k][i];
        for (let j = i; j <= 8; j++) m[k][j] -= r * m[i][j];
      }
  }
  return m.map((row) => row[8]);
}
export function locate(
  d: Uint8ClampedArray,
  w: number,
  h: number,
  width = w,
  height = h,
  previous = -1,
) {
  const points = regions(d, w, h);
  const candidates: Candidate[] = [];
  let best = 0,
    model: number[] | undefined;
  for (const p of points) {
    const neighbors = points.filter((q) => {
      const dist = norm(q.x - p.x, q.y - p.y);
      return (
        q.size > p.size * 0.55 &&
        q.size < p.size * 1.7 &&
        dist > p.size * 0.78 &&
        dist < p.size * 1.65
      );
    });
    for (const r of neighbors)
      for (const b of neighbors) {
        const ax = r.x - p.x,
          ay = r.y - p.y,
          bx = b.x - p.x,
          by = b.y - p.y;
        if (
          ax <= 0 ||
          by <= 0 ||
          Math.abs(ay) > ax * 1.25 ||
          Math.abs(bx) > by * 1.25
        )
          continue;
        const a = norm(ax, ay),
          l = norm(bx, by);
        if (
          Math.abs(ax * bx + ay * by) > 0.36 * a * l ||
          a / l < 0.47 ||
          a / l > 2.12
        )
          continue;
        const matches: [number, number, Point][] = [];
        let residual = 0;
        for (let j = -1; j <= 1; j++)
          for (let i = -1; i <= 1; i++) {
            let nearest: Point | undefined,
              err = 0.32;
            for (const q of points) {
              if (q.size < p.size * 0.5 || q.size > p.size * 1.8) continue;
              const delta =
                norm(q.x - p.x - i * ax - j * bx, q.y - p.y - i * ay - j * by) /
                Math.min(a, l);
              if (delta < err) {
                err = delta;
                nearest = q;
              }
            }
            if (nearest) {
              matches.push([0.5 + i / 3, 0.5 + j / 3, nearest]);
              residual += err;
            }
          }
        const score =
          matches.length - residual + 0.1 * (ax / a + by / l) + p.size / 300;
        if (matches.length < 6) continue;
        if (previous >= 0 && matches.length >= 7) {
          const center = 4 * (Math.round(p.y) * w + Math.round(p.x));
          const seen = label([d[center], d[center + 1], d[center + 2]]);
          if (seen >= 0) candidates.push({ p, ax, ay, bx, by, score, seen });
        }
        if (score <= best || a / l < 0.76 || a / l > 1.32) continue;
        const matrix = fit(matches);
        if (!matrix || Math.abs(matrix[6]) + Math.abs(matrix[7]) > 0.54)
          continue;
        model = matrix;
        best = score;
      }
  }
  if (previous >= 0) {
    const joint = pair(candidates, previous, d, w, h, width, height);
    if (joint) return joint;
  }
  if (!model && candidates.length > 0) return;
  const boundary = model ? undefined : outline(d, w, h);
  model ??= boundary?.model;
  if (!model) return;
  return read(d, w, h, width, height, model, boundary?.grid);
}
function read(
  d: Uint8ClampedArray,
  w: number,
  h: number,
  width: number,
  height: number,
  model: number[],
  grid?: boolean,
) {
  const [a, b, c, e, f, g, k, l] = model;
  // Project only the pixels required for robust color and seam checks.
  const at = (x: number, y: number) => {
    const t = k * x + l * y + 270,
      px = Math.round((a * x + b * y + 270 * c) / t),
      py = Math.round((e * x + f * y + 270 * g) / t);
    return px < 0 || py < 0 || px >= w || py >= h ? -1 : 4 * (py * w + px);
  };
  const raw: RGB[] = [],
    refs: number[] = [];
  let noise = 0,
    edges = 0;
  for (let j = 0; j < 9; j++) {
    const x = 45 + (j % 3) * 90,
      y = 45 + Math.floor(j / 3) * 90;
    const rgb: RGB = [0, 0, 0];
    for (let u = -15; u <= 15; u += 5)
      for (let v = -15; v <= 15; v += 5) {
        const idx = at(x + u, y + v);
        if (idx < 0) return;
        rgb[0] += d[idx];
        rgb[1] += d[idx + 1];
        rgb[2] += d[idx + 2];
      }
    for (let q = 0; q < 3; q++) rgb[q] = Math.round(rgb[q] / 49);
    raw.push(rgb);
    const diff = (i: number) =>
      Math.max(
        Math.abs(rgb[0] - d[i]),
        Math.abs(rgb[1] - d[i + 1]),
        Math.abs(rgb[2] - d[i + 2]),
      );
    let bad = 0;
    for (let u = -16; u <= 16; u += 8)
      for (let v = -16; v <= 16; v += 8) {
        const idx = at(x + u, y + v);
        if (diff(idx) > 48) bad++;
        if (u % 16 === 0 && v % 16 === 0) refs.push(idx);
      }
    if (bad > 4) noise++;
    for (let horizontal = 0; horizontal < 2; horizontal++) {
      if ((horizontal ? x : y) === 225) continue;
      refs.push(at(x + (horizontal ? 45 : 0), y + (horizontal ? 0 : 45)));
      for (let offset = 32; offset <= 58; offset += 2) {
        if (
          diff(
            at(x + (horizontal ? offset : 0), y + (horizontal ? 0 : offset)),
          ) > 35
        ) {
          edges++;
          break;
        }
      }
    }
  }
  const ids = raw.map(label);
  const seen =
    grid === false || noise > 1 || (!grid && edges < 3) || ids.includes(-1)
      ? -1
      : ids[4];
  const angle = Math.atan2(e - g * k, a - c * k);
  const sx = width / w,
    sy = height / h;
  const transform =
    "matrix3d(" +
    [
      (a * sx) / 300,
      (e * sy) / 300,
      0,
      k / 300,
      (b * sx) / 300,
      (f * sy) / 300,
      0,
      l / 300,
      0,
      0,
      1,
      0,
      c * sx,
      g * sy,
      0,
      1,
    ].join(",") +
    ")";
  return {
    raw,
    seen,
    angle,
    transform,
    model,
    refs,
    grid,
    joint: undefined as Joint | undefined,
  };
}
type Candidate = {
  p: Point;
  ax: number;
  ay: number;
  bx: number;
  by: number;
  score: number;
  seen: number;
};
export type Joint = {
  outgoing: number;
  incoming: number;
  dir: number;
  oldGrid: number[];
  newGrid: number[];
  fraction: number;
  second: string;
};
function affine({ p, ax, ay, bx, by }: Candidate) {
  const a = ax * 3,
    b = bx * 3,
    e = ay * 3,
    f = by * 3;
  return [a, b, p.x - (a + b) / 2, e, f, p.y - (e + f) / 2, 0, 0];
}
// Facing edges of two projected sticker lattices must share BOTH endpoints.
// Direction is the screen edge where the new face enters (right, bottom, left, top).
function pair(
  candidates: Candidate[],
  previous: number,
  d: Uint8ClampedArray,
  w: number,
  h: number,
  width: number,
  height: number,
) {
  if (candidates.length < 2) return;
  const sorted = candidates.sort((a, b) => b.score - a.score).slice(0, 22);
  let best = 0,
    selection:
      { a: Candidate; b: Candidate; dir: number; fraction: number } | undefined;
  for (const a of sorted) {
    if (a.seen !== previous) continue;
    for (const b of sorted) {
      if (a.seen === b.seen || Math.abs(a.seen - b.seen) === 3) continue;
      const dx = b.p.x - a.p.x,
        dy = b.p.y - a.p.y;
      const horiz = Math.abs(dx) > Math.abs(dy),
        sign = Math.sign(horiz ? dx : dy);
      const dir = horiz ? (sign > 0 ? 0 : 2) : sign > 0 ? 1 : 3;
      const axis = (p: Candidate) =>
        horiz ? [p.ax, p.ay, p.bx, p.by] : [p.bx, p.by, p.ax, p.ay];
      const [x, y, u, v] = axis(a),
        [X, Y, U, V] = axis(b);
      const span = norm(u, v),
        ratio = norm(x, y) / span,
        other = norm(X, Y) / norm(U, V);
      if (
        ratio > 0.99 ||
        other > 0.99 ||
        Math.abs(ratio * ratio + other * other - 1) > 0.45
      )
        continue;
      const ex = dx - sign * 1.5 * (x + X),
        ey = dy - sign * 1.5 * (y + Y);
      const err =
        Math.max(
          norm(ex + 1.5 * (u - U), ey + 1.5 * (v - V)),
          norm(ex - 1.5 * (u - U), ey - 1.5 * (v - V)),
        ) / span;
      if (err > 0.52) continue;
      const score = a.score + b.score - err * 4;
      if (score > best) {
        best = score;
        selection = { a, b, dir, fraction: other / (ratio + other) };
      }
    }
  }
  if (!selection) return;
  const { a, b, dir, fraction } = selection;
  const left = read(d, w, h, width, height, affine(a), true),
    right = read(d, w, h, width, height, affine(b), true);
  if (!left || !right || left.seen !== a.seen || right.seen !== b.seen) return;
  left.joint = {
    outgoing: a.seen,
    incoming: b.seen,
    dir,
    fraction,
    oldGrid: left.raw.map(label),
    newGrid: right.raw.map(label),
    second: right.transform,
  };
  return left;
}

// Reuse geometry only while sticker interiors and boundary probes stay stable.
// Refresh periodically and always search again after motion or a resize.
export function tracker() {
  let last: ReturnType<typeof locate>,
    age = 0,
    key = "",
    values: number[] = [];
  return (
    d: Uint8ClampedArray,
    w: number,
    h: number,
    width = w,
    height = h,
    prev = -1,
  ) => {
    const shape = [w, h, width, height, prev].join(",");
    if (last && key === shape) {
      let changed = 0;
      for (let j = 0; j < last.refs.length; j++) {
        const i = last.refs[j];
        if (
          Math.abs(values[3 * j] - d[i]) > 12 ||
          Math.abs(values[3 * j + 1] - d[i + 1]) > 12 ||
          Math.abs(values[3 * j + 2] - d[i + 2]) > 12
        ) {
          if (++changed >= 3) break;
        }
      }
      if (changed < 3) {
        if (++age % 6 !== 0) return last;
        const refreshed = read(d, w, h, width, height, last.model, last.grid);
        if (refreshed && refreshed.seen === last.seen) {
          last = refreshed;
          return last;
        }
      }
    }
    const found = locate(d, w, h, width, height, prev);
    last = found && found.seen >= 0 && !found.joint ? found : undefined;
    if (last) {
      key = shape;
      age = 0;
      values = [];
      for (const i of last.refs) values.push(d[i], d[i + 1], d[i + 2]);
    }
    return found;
  };
}
