import { letters } from "./color.ts";
export type Vec = [number, number, number];
export const axes: Vec[] = [
  [0, 1, 0],
  [1, 0, 0],
  [0, 0, 1],
  [0, -1, 0],
  [-1, 0, 0],
  [0, 0, -1],
];
export const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const plus = (a: Vec, b: Vec, t = 1) =>
  a.map((v, i) => v + t * b[i]) as Vec;
const cross = ([x, y, z]: Vec, [a, b, c]: Vec): Vec => [
  y * c - z * b,
  z * a - x * c,
  x * b - y * a,
];
export function rotate(p: Vec, n: Vec, angle: number): Vec {
  const c = Math.cos(angle);
  return plus(
    plus(plus([0, 0, 0], p, c), cross(n, p), Math.sin(angle)),
    n,
    dot(n, p) * (1 - c),
  );
}
export const stickers = Array.from({ length: 54 }, (_, i) => {
  const normal = axes[Math.floor(i / 9)];
  const up = normal[1] ? axes[normal[1] > 0 ? 5 : 2] : axes[0];
  const right = cross(up, normal);
  const center = plus(
    plus(normal, right, (i % 3) - 1),
    up,
    1 - Math.floor((i % 9) / 3),
  );
  return { center, normal, right, up };
});
export function motion(move: string, t: number) {
  const axis = axes[letters.indexOf(move[0])];
  const angle =
    ((t * Math.PI) / 2) *
    (move.endsWith("'") ? 1 : move.endsWith("2") ? -2 : -1);
  return (s: (typeof stickers)[number]) => {
    const active = dot(s.center, axis) > 0.5;
    const apply = (v: Vec) => (active ? rotate(v, axis, angle) : v);
    return {
      active,
      center: apply(s.center),
      normal: apply(s.normal),
      right: apply(s.right),
      up: apply(s.up),
    };
  };
}
