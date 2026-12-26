import { letters } from "./color.ts";
import { axes, dot, rotate, stickers, type Vec } from "./space.ts";

// Each pose is a front and top center in camera coordinates. End in teaching pose.
export const path = "UB RB DB BU LU FU".split(" ");
export const frontOf = (pose: string) => letters.indexOf(pose[0]);
export const topOf = (pose: string) => letters.indexOf(pose[1]);
export function basis(pose: string) {
  const front = axes[frontOf(pose)],
    up = axes[topOf(pose)];
  const right = rotate(front, up, Math.PI / 2).map(Math.round) as Vec;
  return (v: Vec): Vec => [dot(v, right), dot(v, up), dot(v, front)];
}
export function transition(from: string, to: string) {
  const dir = basis(from)(axes[frontOf(to)]);
  const axis = dir[0] ? axes[0] : axes[1];
  const angle = ((dir[1] - dir[0]) * Math.PI) / 2;
  const text = dir[0]
    ? dir[0] > 0
      ? "往左"
      : "往右"
    : dir[1] > 0
      ? "往下"
      : "往上";
  return { axis, angle, text: "整顆" + text + "翻 90°" };
}
// For each canonical facelet, find its actual row and column on screen.
export function indices(pose: string) {
  const offset = frontOf(pose) * 9,
    project = basis(pose);
  return stickers.slice(offset, offset + 9).map((s) => {
    const [x, y] = project(s.center);
    return (1 - y) * 3 + x + 1;
  });
}
export function canonical<T>(data: T[], pose: string) {
  return indices(pose).map((i) => data[i]);
}
export function onScreen<T>(data: T[], pose: string) {
  const out: T[] = [];
  indices(pose).forEach((j, i) => (out[j] = data[i]));
  return out;
}

// Reconstruct the top center from the measured position of the adjacent
// center. No assumption about which way the user rolled the cube is needed.
export function linkedPose(face: number, neighbor: number, dir: number) {
  const side = [axes[1], axes[3], axes[4], axes[0]][dir];
  for (let i = 0; i < 6; i++) {
    if (dot(axes[face], axes[i]) !== 0) continue;
    const pose = letters[face] + letters[i];
    if (dot(basis(pose)(axes[neighbor]), side) === 1) return pose;
  }
  throw Error("Non-adjacent centers");
}
export const direction = ["往左", "往上", "往右", "往下"];
export function alignGrid<T>(raw: T[], labels: number[], reference: number[]) {
  let best = 10,
    matches = 0,
    aligned = raw;
  const rotate = [6, 3, 0, 7, 4, 1, 8, 5, 2];
  for (let i = 0; i < 4; i++) {
    const errors = labels.filter((v, j) => reference[j] !== v).length;
    if (errors < best) {
      best = errors;
      aligned = raw;
      matches = 1;
    } else if (errors === best && labels.join("") !== reference.join(""))
      matches++;
    raw = rotate.map((j) => raw[j]);
    labels = rotate.map((j) => labels[j]);
  }
  return best <= 1 && matches === 1 ? aligned : undefined;
}
