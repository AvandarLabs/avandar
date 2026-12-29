import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { CursorMotionHelpers } from "../../../CursorMotionHelpers";
import targets from "../../cursor-targets.json";
import { measuredPath } from "../../measuredPath";
import { getMountedTargets } from "./getMountedTargets";
import type { CursorKind } from "../../../CursorMotionHelpers";

const BEATS = targets.explorer.map((beat) => {
  return { ...beat, cursor: "pointer" as const };
});

/** The pointer's shape while it rests on one target after its click. */
function _getRestingCursor({
  target,
  frame,
}: Readonly<{ target: string; frame: number }>): CursorKind {
  const beats = BEATS.filter(propEq("target", target));
  return CursorMotionHelpers.cursorOnTarget({
    frame,
    path: measuredPath({ beats }),
    targets: getMountedTargets({ beats, frame }),
  });
}

["explorer-edit-query", "explorer-run-query"].forEach((target) => {
  test(`the pointer lets go of ${target} on the frame after its click`, () => {
    const { frame } = BEATS.find(propEq("target", target))!;
    assert.equal(_getRestingCursor({ target, frame }), "pointer");
    assert.equal(_getRestingCursor({ target, frame: frame + 1 }), "default");
    assert.equal(_getRestingCursor({ target, frame: frame + 200 }), "default");
  });
});

test("the pointer keeps its shape on a control its click leaves in place", () => {
  const target = "explorer-sql-mode";
  const { frame } = BEATS.find(propEq("target", target))!;
  assert.equal(_getRestingCursor({ target, frame: frame + 30 }), "pointer");
});
