// Vote for parallel boundaries in two perpendicular directions. The outer
// silhouette remains visible even when identical stickers merge into one blob.
export function outline(d: Uint8ClampedArray, w: number, h: number) {
  const radius = Math.ceil(Math.hypot(w, h)) + 4,
    stride = radius * 2;
  const bins = new Float32Array(90 * stride);
  const cos = Array.from({ length: 90 }, (_, i) =>
    Math.cos((i * Math.PI) / 90),
  );
  const sin = cos.map((_, i) => Math.sin((i * Math.PI) / 90));
  for (let y = 3; y < h - 3; y++)
    for (let x = 3; x < w - 3; x++) {
      const i = 4 * (y * w + x);
      let dx = 0,
        dy = 0,
        m = 0;
      for (let j = i; j < i + 3; j++) {
        const gx = d[j + 8] - d[j - 8],
          gy = d[j + w * 8] - d[j - w * 8];
        if (gx * gx + gy * gy > m) {
          dx = gx;
          dy = gy;
          m = gx * gx + gy * gy;
        }
      }
      if (m < 900) continue;
      const dir = Math.round((Math.atan2(dy, dx) * 90) / Math.PI);
      for (let off = -5; off <= 5; off++) {
        const a = (dir + off + 90) % 90;
        bins[a * stride + radius + Math.round(x * cos[a] + y * sin[a])] += 1;
      }
    }
  function peaks(a: number) {
    const lines: { p: number; v: number }[] = [];
    const offset = a * stride + radius;
    let v = 0;
    for (let j = 0; j < stride; j++) {
      v += bins[a * stride + j];
      if (j >= 5) v -= bins[a * stride + j - 5];
      if (v < 55) continue;
      const p = a * stride + j - 2 - offset;
      const prev = lines.at(-1);
      if (prev && p - prev.p < 9) {
        if (v > prev.v) {
          prev.p = p;
          prev.v = v;
        }
      } else lines.push({ p, v });
    }
    return lines
      .sort((a, b) => b.v - a.v)
      .slice(0, 12)
      .sort((a, b) => a.p - b.p);
  }
  let best = 0,
    model: number[] | undefined,
    grid = false;
  for (let i = -22; i <= 22; i++) {
    const a = (i + 90) % 90,
      c = Math.cos((i * Math.PI) / 90),
      s = Math.sin((i * Math.PI) / 90);
    const xs = peaks(a),
      ys = peaks(i + 45);
    if (i < 0) {
      xs.reverse();
      for (const x of xs) x.p *= -1;
    }
    for (let j = 0; j < xs.length; j++)
      for (let k = j + 1; k < xs.length; k++) {
        const dx = xs[k].p - xs[j].p;
        if (dx < 62 || dx > Math.min(w, h) * 0.99) continue;
        for (let r = 0; r < ys.length; r++)
          for (let t = r + 1; t < ys.length; t++) {
            const dy = ys[t].p - ys[r].p;
            if (Math.abs(dx - dy) > dx * 0.12) continue;
            const size = (dx + dy) / 2;
            const x0 = (xs[k].p + xs[j].p - size) / 2,
              y0 = (ys[r].p + ys[t].p - size) / 2;
            const x = x0 * c - y0 * s,
              y = x0 * s + y0 * c;
            const at = (u: number, v: number) => {
              const px = Math.round(x + size * (u * c - v * s)),
                py = Math.round(y + size * (u * s + v * c));
              return px < 0 || px >= w || py < 0 || py >= h
                ? -1
                : 4 * (py * w + px);
            };
            if ([at(0, 0), at(0, 1), at(1, 0), at(1, 1)].includes(-1)) continue;
            const strength =
              Math.min(xs[j].v, xs[k].v, ys[r].v, ys[t].v) / size;
            if (strength < 0.5) continue;
            const diff = (a: number, b: number) =>
              a < 0 || b < 0
                ? 0
                : Math.max(
                    Math.abs(d[a] - d[b]),
                    Math.abs(d[a + 1] - d[b + 1]),
                    Math.abs(d[a + 2] - d[b + 2]),
                  );
            let outer = 0,
              inner = 0;
            for (const vertical of [false, true])
              for (const line of [0, 1, 2, 3]) {
                let hits = 0;
                for (let n = 1; n <= 24; n++) {
                  const p = n / 25,
                    q = line / 3;
                  const index = (delta: number) =>
                    vertical ? at(q + delta, p) : at(p, q + delta);
                  const start = index(-0.052);
                  let contrast = 0;
                  for (let z = -4; z <= 5; z++)
                    contrast = Math.max(contrast, diff(start, index(z * 0.01)));
                  if (contrast > (line === 0 || line === 3 ? 32 : 17)) hits++;
                }
                if (line === 0 || line === 3) outer += hits;
                else inner += hits;
              }
            if (outer < 68) continue;
            const score =
              outer +
              inner * 0.65 +
              Math.min(3, strength) * 6 +
              size * 0.05 -
              Math.abs(dx - dy) * 0.35;
            if (score > best) {
              best = score;
              grid = inner >= 20;
              model = [size * c, -size * s, x, size * s, size * c, y, 0, 0];
            }
          }
      }
  }
  if (model) return { model, grid };
}
