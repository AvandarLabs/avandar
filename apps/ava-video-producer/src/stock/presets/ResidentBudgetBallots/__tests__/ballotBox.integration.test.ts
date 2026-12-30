/** The box opens after the last cast paper and leaves before the count. */
import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { getSharedBox } from "./ballotPaint";
import {
  getBallotFrame,
  getQuarterFrames,
  getSampledFrames,
  INPUTS,
  type BallotFrame,
} from "./ballotStage";
import type { Input } from "../ResidentBudgetBallots.schema";

/** The markup of the box and its lid, whatever they are drawn with. */
function _getBoxMarkup(frame: Readonly<BallotFrame>): string {
  return JSON.stringify(
    frame.shapes
      .filter(({ markers }) => {
        return "data-ballot-box" in markers || "data-ballot-lid" in markers;
      })
      .map(({ attributes, ink }) => {
        return { attributes, ink };
      }),
  );
}

/** Whether every paper has come up out of its container by a frame. */
function _isAllOut({
  input,
  frame,
}: Readonly<{ input: Input; frame: number }>): boolean {
  const opening = getBallotFrame({ frame: 0, input }).boxFront!.top;
  return getBallotFrame({ frame: 84, input }).tallyPapers.every(({ key }) => {
    return getQuarterFrames({ from: 84, to: Math.min(frame, 116) }).some(
      (earlier) => {
        const paper = getBallotFrame({
          frame: earlier,
          input,
        }).tallyPapers.find(propEq("key", key));
        return paper !== undefined && paper.sheet.bottom <= opening;
      },
    );
  });
}

(["changed", "abstained-stacks"] as const).forEach((name) => {
  test(`eight abstentions leave the box closed and still: ${name}`, () => {
    const input = INPUTS[name];
    const first = getBallotFrame({ frame: 0, input });
    assert.ok(first.boxFront);
    getSampledFrames({ from: 0, to: 167 }).forEach((frame) => {
      const drawn = getBallotFrame({ frame, input });
      assert.equal(_getBoxMarkup(drawn), _getBoxMarkup(first), `f${frame}`);
      [...drawn.residentPapers, ...drawn.tallyPapers].forEach(({ ink }) => {
        assert.ok(!ink || !getSharedBox(ink, drawn.boxFront!), `f${frame}`);
      });
    });
    const held = getBallotFrame({ frame: 146, input });
    assert.deepEqual(held.counts, [0, 0, 0, 8]);
    assert.equal(held.tallyPapers.length, 8);
    assert.ok(
      held.headings.some(({ label }) => {
        return label === input.closingNote;
      }),
    );
  });
});

test("the box opens four frames after the last cast at the earliest", () => {
  (["default", "dense", "mixed"] as const).forEach((name) => {
    const input = INPUTS[name];
    const closed = _getBoxMarkup(getBallotFrame({ frame: 0, input }));
    const lastCast = getSampledFrames({ from: 36, to: 77 }).filter((frame) => {
      return getBallotFrame({ frame, input }).residentPapers.some(({ ink }) => {
        return ink !== undefined;
      });
    });
    assert.ok(lastCast.at(-1)! + 0.25 <= 71, name);
    getSampledFrames({ from: 0, to: 77 }).forEach((frame) => {
      assert.equal(
        _getBoxMarkup(getBallotFrame({ frame, input })),
        closed,
        `${name} f${frame}`,
      );
    });
    assert.notEqual(
      _getBoxMarkup(getBallotFrame({ frame: 77.5, input })),
      closed,
    );
  });
});

test("the box stays until its last paper is out, then leaves the lanes", () => {
  (["default", "dense", "mixed"] as const).forEach((name) => {
    const input = INPUTS[name];
    getSampledFrames({ from: 84, to: 146 }).forEach((frame) => {
      const { boxFront, tallyPapers } = getBallotFrame({ frame, input });
      const isAllOut = _isAllOut({ input, frame });
      assert.ok(boxFront || isAllOut, `${name} f${frame}: the box left early`);
      tallyPapers.forEach(({ key, sheet }) => {
        assert.ok(
          !boxFront || !isAllOut || !getSharedBox(sheet, boxFront),
          `${name} f${frame}: ${key} meets the box`,
        );
      });
    });
    assert.equal(getBallotFrame({ frame: 146, input }).boxFront, undefined);
  });
});
