import assert from "node:assert/strict";
import test from "node:test";
import { getCueProgress } from "./getCueProgress";

const FADE = { cue: 40, frames: 8, last: 52 };

function _easeEvenly(progress: number): number {
  return progress;
}

test("the cue frame shows a first trace and nothing shows before it", () => {
  const getAt = (frame: number): number => {
    return getCueProgress({ ...FADE, frame, easing: _easeEvenly });
  };
  assert.equal(getAt(39.75), 0);
  assert.ok(getAt(40) > 0);
  assert.ok(getAt(47) < 1);
  assert.equal(getAt(48), 1);
});

test("a slow theme is still done by the last frame", () => {
  const slow = { ...FADE, frames: 90, easing: _easeEvenly };
  assert.ok(getCueProgress({ ...slow, frame: 51 }) < 1);
  assert.equal(getCueProgress({ ...slow, frame: 52 }), 1);
});
