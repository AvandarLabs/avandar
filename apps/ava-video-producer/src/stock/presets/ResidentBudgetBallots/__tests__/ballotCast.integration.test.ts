/** Residents mark in private and their papers drop out of sight. */
import assert from "node:assert/strict";
import test from "node:test";
import { assertScreenedMarks, getInkedShapes } from "./assertScreenedMarks";
import {
  getBallotFrame,
  getQuarterFrames,
  getSampledFrames,
  INPUT_NAMES,
  INPUTS,
  type BallotFrame,
} from "./ballotStage";

/** The first frame on which no resident may be linked to a paper. */
const ANONYMOUS_FROM = 76;

/** Asserts that one paper sinks behind an edge it is never seen below. */
function _assertDropsBehindMouth({
  drawn,
  index,
  marker,
}: Readonly<{
  drawn: readonly BallotFrame[];
  index: number;
  /** Marks the shape whose upper edge is the mouth. */
  marker: string;
}>): void {
  const seen = drawn.flatMap(({ residentPapers, shapes }) => {
    const paper = residentPapers.find(({ key }) => {
      return key === String(index);
    });
    const mouth = shapes.find(({ markers }) => {
      return marker in markers;
    });
    assert.ok(mouth, `there is no ${marker}`);
    return paper?.ink
      ? [{ sheet: paper.sheet, ink: paper.ink, mouth: mouth.shape }]
      : [];
  });
  assert.ok(seen.length > 0, `paper ${index} was never seen`);
  seen.forEach(({ sheet, ink, mouth }) => {
    assert.ok(ink.bottom <= mouth.top + 1e-6, `paper ${index} shows`);
    if (sheet.bottom > mouth.top) {
      assert.ok(sheet.left >= mouth.left && sheet.right <= mouth.right);
    }
  });
  const { ink } = seen[seen.length - 1];
  assert.ok(ink.bottom - ink.top < 20, `paper ${index} pops out of sight`);
}

INPUT_NAMES.forEach((name) => {
  test(`each cast paper drops out of sight behind the mouth: ${name}`, () => {
    const input = INPUTS[name];
    const frames = getQuarterFrames({ from: 36, to: ANONYMOUS_FROM });
    const drawn = frames.map((frame) => {
      return getBallotFrame({ frame, input });
    });
    input.ballots.forEach(({ projectId }, index) => {
      const marker =
        projectId === null ? "data-side-screen" : "data-ballot-lid";
      _assertDropsBehindMouth({ drawn, index, marker });
    });
    assert.ok(
      drawn.at(-1)!.residentPapers.every(({ ink }) => {
        return ink === undefined;
      }),
    );
  });

  test(`no mark, ID or hand is in sight between casting and counting: ${name}`, () => {
    const input = INPUTS[name];
    getSampledFrames({ from: 17, to: 147 }).forEach((frame) => {
      const { shapes, paperTexts, tallyPapers } = getBallotFrame({
        frame,
        input,
      });
      assert.ok(
        frame < ANONYMOUS_FROM ||
          getInkedShapes({ shapes, marker: "data-ballot-hand" }).length === 0,
        `f${frame}: a hand is out`,
      );
      assertScreenedMarks({ shapes, label: `f${frame}` });
      paperTexts.forEach((text) => {
        const paper = tallyPapers.find(({ key }) => {
          return key === text.markers["data-ballot"];
        });
        assert.ok(paper && frame > 108, `f${frame}: ${text.label} is read`);
      });
    });
  });
});

test("hands only touch papers at arm's length", () => {
  INPUT_NAMES.forEach((name) => {
    getSampledFrames({ from: 17, to: ANONYMOUS_FROM }).forEach((frame) => {
      const drawn = getBallotFrame({ frame, input: INPUTS[name] });
      drawn.shapes
        .filter(({ markers }) => {
          return "data-ballot-hand" in markers;
        })
        .forEach(({ shape }) => {
          const length = Math.hypot(
            shape.right - shape.left,
            shape.bottom - shape.top,
          );
          assert.ok(length <= 48, `${name} f${frame}: ${length}`);
        });
    });
  });
});
