import Cube from "cubejs";
import { letters, names, tops } from "./color.ts";
const solved = new Cube().asString();
const parity = (p: number[]) =>
  p.reduce((n, x, i) => n + p.slice(i + 1).filter((y) => x > y).length, 0) % 2;
const sum = (v: number[]) => v.reduce((a, b) => a + b, 0);
const pieces = [
  [8, 9, 20],
  [6, 18, 38],
  [0, 36, 47],
  [2, 45, 11],
  [29, 26, 15],
  [27, 44, 24],
  [33, 53, 42],
  [35, 17, 51],
  [5, 10],
  [7, 19],
  [3, 37],
  [1, 46],
  [32, 16],
  [28, 25],
  [30, 43],
  [34, 52],
  [23, 12],
  [21, 41],
  [50, 39],
  [48, 14],
];
export function validate(s: string) {
  const counts = names.map((_, i) => s.split(letters[i]).length - 1);
  if (counts.some((n) => n !== 9))
    return (
      "每色要有 9 格。請檢查" +
      counts
        .map((n, i) => (n === 9 ? "" : names[i] + "色 " + n + " 格"))
        .filter(Boolean)
        .join("、")
    );
  const key = (state: string, p: number[]) =>
    p
      .map((i) => state[i])
      .sort()
      .join("");
  const keys = pieces.map((p) => key(s, p));
  const bad = pieces.find(
    (_, i) =>
      !pieces.some((p) => key(solved, p) === keys[i]) ||
      keys.indexOf(keys[i]) !== i,
  );
  if (bad)
    return (
      "請檢查" +
      bad.map((i) => names[Math.floor(i / 9)] + "面").join("、") +
      "交界的顏色，或確認拍攝方向。"
    );
  const cube = Cube.fromString(s);
  const { co, eo, cp, ep } = cube;
  if (
    cube.asString() !== s ||
    sum(co) % 3 ||
    sum(eo) % 2 ||
    parity(cp) !== parity(ep)
  ) {
    const suspects = pieces.filter((_, i) =>
      i < 8 ? co[i] || cp[i] !== i : eo[i - 8] || ep[i - 8] !== i - 8,
    );
    const score = names.map((name, i) => ({
      name,
      n: suspects.flat().filter((x) => Math.floor(x / 9) === i).length,
    }));
    return (
      "方塊方向對不上，建議先核對" +
      score
        .sort((a, b) => b.n - a.n)
        .slice(0, 2)
        .map((x) => x.name + "面")
        .join("和") +
      "的上緣與顏色。"
    );
  }
  return "";
}
export function plan(s: string) {
  const cube = Cube.fromString(s);
  if (cube.isSolved()) return [];
  // Avoid lengthy two-phase detours when one turn finishes the puzzle.
  const single = [...letters]
    .flatMap((f) => [f, f + "'", f + "2"])
    .find((m) => Cube.fromString(s).move(m).isSolved());
  const moves = (single ?? cube.solve()).trim().split(/\s+/);
  const states = moves.map((move) => {
    const { co, eo, ep, cp } = cube;
    const cross = [4, 5, 6, 7].every((i) => ep[i] === i && !eo[i]);
    const bottom = cross && [4, 5, 6, 7].every((i) => cp[i] === i && !co[i]);
    const middle =
      bottom && ep.slice(8).every((x, i) => x === 8 + i && !eo[i + 8]);
    const aligned = !sum(co) && !sum(eo) && ep.slice(8).every((x) => x >= 8);
    const stage = middle
      ? !sum(eo)
        ? "頂層還原"
        : "頂層十字"
      : bottom
        ? "第二層邊塊"
        : cross
          ? "第一層角塊"
          : aligned
            ? "調整方塊位置"
            : "整理角塊與邊塊方向";
    const before = cube.asString();
    cube.move(move);
    return { before, move, stage, aligned, cross, bottom, middle };
  });
  if (!cube.isSolved()) throw Error();
  return states.map(({ before, move, stage }, i) => {
    const rest = states.slice(i);
    // Only name a layer once the earlier layers stay intact at step boundaries.
    if (i === moves.length - 1) return { before, move, stage: "最後還原" };
    if (rest.every((x) => x.middle)) return { before, move, stage };
    if (rest.every((x) => x.bottom))
      return { before, move, stage: "第二層邊塊" };
    if (rest.every((x) => x.cross))
      return { before, move, stage: "第一層角塊" };
    if (states[i + 1].cross && rest.slice(1).every((x) => x.cross))
      return { before, move, stage: "底層十字" };
    return {
      before,
      move,
      stage: rest.every((x) => x.aligned)
        ? "調整方塊位置"
        : "整理角塊與邊塊方向",
    };
  });
}

// Independently rotate each face, pruning impossible cubies as soon as all
// their stickers are available. Deduplicate symmetric faces and stop at two.
export function orientations(
  s: string,
  fixed: ReadonlySet<number> = new Set(),
) {
  const choices = Array.from({ length: 6 }, (_, i) => {
    let side = s.slice(i * 9, i * 9 + 9);
    const options = new Set<string>();
    for (let j = 0; j < (fixed.has(i) ? 1 : 4); j++) {
      options.add(side);
      side = [6, 3, 0, 7, 4, 1, 8, 5, 2].map((k) => side[k]).join("");
    }
    return [...options];
  });
  const results: string[] = [];
  const key = (state: string, p: number[]) =>
    p
      .map((i) => state[i])
      .sort()
      .join("");
  const allowed = new Set(pieces.map((p) => key(solved, p)));
  function visit(prefix: string) {
    if (results.length >= 2) return;
    const found = new Set<string>();
    for (const p of pieces) {
      if (Math.max(...p) >= prefix.length) continue;
      const id = key(prefix, p);
      if (!allowed.has(id) || found.has(id)) return;
      found.add(id);
    }
    if (prefix.length === 54) {
      if (!validate(prefix)) results.push(prefix);
      return;
    }
    for (const side of choices[prefix.length / 9]) visit(prefix + side);
  }
  visit("");
  return results;
}
export function watchMove(state: string, move: string) {
  const after = Cube.fromString(state).move(move).asString();
  const candidates = [...letters]
    .flatMap((f) => [f, f + "'", f + "2"])
    .map((m) => ({
      m,
      side: Cube.fromString(state).move(m).asString().slice(18, 27),
    }));
  return (observed: string, side = 2) => {
    const face = (s: string) => s.slice(side * 9, side * 9 + 9);
    const start = face(state),
      goal = face(after);
    const result = (tip: string, arrow = false, roll = 0) => ({
      tip,
      arrow,
      side,
      roll,
    });
    const rotations = [observed];
    for (let i = 1; i <= 3; i++)
      rotations.push(
        [6, 3, 0, 7, 4, 1, 8, 5, 2].map((j) => rotations[i - 1][j]).join(""),
      );
    const match = rotations
      .map((v, i) => (v === start || v === goal ? i : -1))
      .filter((i) => i >= 0);
    const correction = match.length === 1 ? match[0] : 0;
    const roll = correction === 3 ? 1 : -correction;
    if (side !== 2) {
      const hint = [
        "把白面翻到上方",
        "把紅面轉向右側",
        "",
        "把黃面翻到底下",
        "把橘面轉向左側",
        "整顆左右轉半圈",
      ][side];
      if (roll)
        return result(
          "先讓" + names[tops[side]] + "色中心朝上，再" + hint,
          false,
          roll,
        );
      return result(
        (match.length !== 1
          ? "先讓" + names[tops[side]] + "色中心朝上，再"
          : "") +
          hint +
          "，讓綠面朝鏡頭",
      );
    }
    if (start === goal && observed === start)
      return result("正面不會變，請看立體示範，轉完自行確認", true);
    if (observed === start)
      return result("正面吻合，保持白色中心朝上，跟著示範轉", true);
    if (observed === goal)
      return result(
        move[0] === "F"
          ? "正面吻合，確認白色中心仍朝上再繼續"
          : "正面顏色吻合，可以往下一步",
      );
    if (roll && move[0] !== "F")
      return result(
        "綠面保持朝鏡頭，整顆" +
          (roll === 1
            ? "逆時針轉 90°"
            : roll === -1
              ? "順時針轉 90°"
              : "轉 180°") +
          "，讓白色朝上",
        false,
        roll,
      );
    const possible = candidates.filter((c) => c.side === observed);
    if (possible.length === 1) {
      const actual = possible[0].m;
      if (actual[0] !== move[0])
        return result("可能轉到另一層，請先還原剛才的動作");
      if (move.endsWith("2")) return result("再往同方向轉四分之一圈");
      if (actual.endsWith("2"))
        return result("好像多轉了四分之一圈，請對照轉後圖");
      return result("方向似乎相反，請先轉回來");
    }
    const mismatch = (s: string) =>
      [...observed].filter((c, i) => s[i] !== c).length;
    if (Math.min(mismatch(start), mismatch(goal)) === 1)
      return result(
        "有一格看不清，請移開手指或避開反光，再對照下圖",
        mismatch(start) === 1,
      );
    return result("目前無法確認。請比對轉前與轉後圖，若兩者都不同可重新掃描");
  };
}

// Identify repairs for a single misclassified sticker without changing it.
export function suspects(s: string) {
  const counts = [...letters].map((l) => s.split(l).length - 1);
  const over = counts.indexOf(10),
    under = counts.indexOf(8);
  const affected = new Set<number>();
  if (over >= 0 && under >= 0) {
    for (let i = 0; i < 54; i++) {
      if (i % 9 === 4 || s[i] !== letters[over]) continue;
      const repaired = s.slice(0, i) + letters[under] + s.slice(i + 1);
      if (!validate(repaired)) affected.add(Math.floor(i / 9));
    }
  }
  return [...affected];
}
