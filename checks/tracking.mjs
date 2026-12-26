import { tracker } from "../src/vision.ts";
import assert from "node:assert/strict";
import Cube from "cubejs";
const colors = [
  [239, 232, 225],
  [210, 30, 45],
  [24, 192, 100],
  [251, 211, 22],
  [244, 109, 19],
  [25, 81, 191],
];
const w = 460,
  h = 346;
const moves = ["x'", "y", "y", "x'", "y", "y"];
const cube = new Cube().move("R U L2 F B' D");
const faces = moves.map((m) => cube.move(m).asString().slice(18, 27));
function make(i, deg, noise = 0) {
  const a = (deg * Math.PI) / 180,
    d = new Uint8ClampedArray(w * h * 4);
  const vert = i === 2;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const X = (x - w / 2) / 178,
        Y = (y - h / 2) / 178;
      const u = vert ? -Y : X,
        v = vert ? X : Y,
        c = Math.cos(a),
        s = Math.sin(a),
        mid = (c - s) / 2;
      let rgb = [58, 41, 42];
      if (Math.abs(v) < 0.5 && u > -(s + c) / 2 && u < (s + c) / 2) {
        const pos = u < mid ? 1 + (u - mid) / c : (u - mid) / s;
        const tx = vert ? v + 0.5 : pos,
          ty = vert ? 1 - pos : v + 0.5;
        const cell = Math.floor(tx * 3) + Math.floor(ty * 3) * 3;
        rgb =
          Math.abs(((tx * 3) % 1) - 0.5) > 0.46 ||
          Math.abs(((ty * 3) % 1) - 0.5) > 0.46
            ? [9, 8, 10]
            : colors["URFDLB".indexOf(faces[i + Number(u >= mid)][cell])];
      }
      const k = (y * w + x) * 4;
      for (let j = 0; j < 3; j++)
        d[k + j] = rgb[j] + (noise ? Math.random() * 4 - 2 : 0);
    }
  return d;
}

const scan = tracker();
for (let i = 0; i < 5; i++) {
  const prev = "URFDLB".indexOf(faces[i][4]),
    next = "URFDLB".indexOf(faces[i + 1][4]);
  let fraction = 0;
  for (const a of [0, 35, 40, 45, 50, 55]) {
    const r = scan(make(i, a), w, h, w, h, prev);
    if (!a) {
      assert.equal(r.seen, prev);
      continue;
    }
    assert.equal(r.joint.incoming, next);
    assert.equal(r.joint.dir, i === 2 ? 3 : 0);
    assert(r.joint.fraction > fraction);
    fraction = r.joint.fraction;
  }
}
assert.equal(scan(new Uint8ClampedArray(w * h * 4), w, h), undefined);
console.log("25 adjacent-face frames passed, frame loss clears tracking");
