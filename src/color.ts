export const letters = "URFDLB";
export const names = ["白", "紅", "綠", "黃", "橘", "藍"];
export const colors = [
  "#fffefa",
  "#ed4252",
  "#16b580",
  "#ffdb29",
  "#ff8826",
  "#387ff3",
];
export const tops = [5, 0, 0, 2, 0, 0];
export type RGB = [number, number, number];
const standards: RGB[] = [
  [240, 240, 240],
  [215, 30, 40],
  [20, 170, 82],
  [255, 220, 20],
  [250, 106, 16],
  [25, 85, 205],
];
function hsv([r, g, b]: RGB) {
  const v = Math.max(r, g, b),
    d = v - Math.min(r, g, b);
  const h =
    d === 0
      ? 0
      : 60 *
        (v === r ? (g - b) / d : v === g ? 2 + (b - r) / d : 4 + (r - g) / d);
  return [(360 + h) % 360, d / (v || 1), v / 255];
}
function distance(a: RGB, b: RGB) {
  const [h, s, v] = hsv(a),
    [k, t, w] = hsv(b);
  const angle = Math.min(Math.abs(h - k), 360 - Math.abs(h - k));
  return (
    (angle / 45) ** 2 * Math.min(s, t) ** 2 +
    2 * (s - t) ** 2 +
    0.09 * (v - w) ** 2
  );
}
export function classify(
  samples: RGB[],
  index: number,
  faces: (RGB[] | null)[],
) {
  const refs = standards.map((c, i) => faces[i]?.[4] ?? c);
  // Only compensate small exposure shifts. All six actual centers replace defaults as scans arrive.
  const gain = Math.max(
    0.78,
    Math.min(1.28, Math.max(...standards[index]) / Math.max(...samples[4])),
  );
  return samples.map((rgb, j) => {
    const adjusted = rgb.map((c) => c * gain) as RGB;
    const scores = refs.map(
      (ref, i) =>
        distance(rgb, ref) * 0.84 + distance(adjusted, standards[i]) * 0.16,
    );
    return j === 4 ? index : scores.indexOf(Math.min(...scores));
  });
}
export function sample(data: Uint8ClampedArray, size: number): RGB[] {
  return Array.from({ length: 9 }, (_, i) => {
    const x = Math.floor((((i % 3) + 0.5) * size) / 3),
      y = Math.floor(((Math.floor(i / 3) + 0.5) * size) / 3),
      r = Math.floor(size / 18);
    const sum: RGB = [0, 0, 0];
    for (let a = y - r; a < y + r; a++)
      for (let b = x - r; b < x + r; b++)
        for (let c = 0; c < 3; c++) sum[c] += data[(a * size + b) * 4 + c];
    return sum.map((c) => Math.round(c / (4 * r * r))) as RGB;
  });
}

export function label(rgb: RGB) {
  const [h, s, v] = hsv(rgb);
  if (v < 0.16) return -1;
  if (s < 0.47) return v > 0.34 ? 0 : -1;
  if (h < 13 || h > 325) return 1;
  if (h < 40) return 4;
  if (h < 78) return 3;
  if (h < 177) return 2;
  if (h < 265) return 5;
  return -1;
}
// Unlike classify(), this never assumes the center matches the requested face.
export function detectFace(data: Uint8ClampedArray, raw: RGB[], grid = false) {
  const labels = raw.map(label);
  if (labels.includes(-1)) return -1;
  // Check sticker interiors and look for transitions near the four grid lines.
  let edges = 0,
    noisy = 0;
  for (let i = 0; i < 9; i++) {
    const x = 45 + 90 * (i % 3),
      y = 45 + 90 * Math.floor(i / 3);
    const diff = (a: number, b: number) =>
      Math.max(
        ...raw[i].map((v, c) => Math.abs(v - data[4 * (270 * b + a) + c])),
      );
    let outliers = 0;
    for (let a = -18; a <= 18; a += 6)
      for (let b = -18; b <= 18; b += 6)
        if (diff(x + a, y + b) > 48) outliers++;
    if (outliers > 9) noisy++;
    for (const horizontal of [true, false]) {
      if ((horizontal ? x : y) === 225) continue;
      for (let d = 30; d <= 60; d++) {
        if (diff(x + (horizontal ? d : 0), y + (horizontal ? 0 : d)) > 35) {
          edges++;
          break;
        }
      }
    }
  }
  return noisy <= 1 && (grid || edges >= 3) ? labels[4] : -1;
}
