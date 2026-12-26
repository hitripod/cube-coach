import assert from "node:assert/strict";
import Cube from "cubejs";
import {
  path,
  canonical,
  onScreen,
  linkedPose,
  alignGrid,
  frontOf,
} from "../src/scan.ts";
import { letters } from "../src/color.ts";
import { validate } from "../src/cube.ts";

// Generate observations independently via cubejs whole-cube turns.
const turns = ["x'", "y", "y", "x'", "y", "y"];
for (let n = 0; n < 100; n++) {
  const cube = Cube.random(),
    initial = cube.asString(),
    recorded = [];
  for (const [i, m] of turns.entries()) {
    const s = cube.move(m).asString(),
      pose = path[i],
      side = frontOf(pose);
    assert.equal(s[22] + s[4], pose);
    const screen = [...s.slice(18, 27)].map((c) => letters.indexOf(c));
    recorded[side] = canonical(screen, pose);
    if (i) {
      const dir = i === 3 ? 3 : 0;
      const prev = frontOf(path[i - 1]);
      assert.equal(linkedPose(prev, side, dir), path[i - 1]);
      assert.equal(linkedPose(side, prev, (dir + 2) % 4), pose);
      const rolled = [6, 3, 0, 7, 4, 1, 8, 5, 2].map((k) => screen[k]);
      assert.deepEqual(
        alignGrid(rolled, rolled, recorded[side]),
        recorded[side],
      );
      assert.deepEqual(onScreen(recorded[side], pose), screen);
    }
  }
  assert.equal(cube.asString(), initial);
  const state = recorded
    .flat()
    .map((c) => letters[c])
    .join("");
  assert.equal(state, initial);
  assert.equal(validate(state), "");
}
console.log("100 cube states reconstructed, 500 adjacent poses matched");
