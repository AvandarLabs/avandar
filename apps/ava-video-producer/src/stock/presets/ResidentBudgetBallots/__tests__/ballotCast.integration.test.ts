/** Residents mark in private and their papers drop out of sight. */
import assert from "node:assert/strict";
import test from "node:test";
import { assertPapersApart } from "./assertPapersApart";
import { assertScreenedMarks, getInkedShapes } from "./assertScreenedMarks";
import {
  getBallotFrame,
  getQuarterFrames,
  getSampledFrames,
  INPUT_NAMES,
  INPUTS,
  type BallotFrame,
} from "./ballotStage";

/** The edge a paper goes in at. */
type Mouth = { left: number; right: number; y: number; order: number };

/** The first frame on which no resident may be linked to a paper. */
const ANONYMOUS_FROM = 76;

/** Where papers go in: the middle of the slot, or a screen's upper edge. */
function _getMouth({
  frame: { shapes },
  isAbstaining,
}: Readonly<{ frame: BallotFrame; isAbstaining: boolean }>): Mouth {
  const marker = isAbstaining ? "data-side-screen" : "data-ballot-slot";
  const { shape, order } =
    shapes.find(({ markers }) => {
      return marker in markers;
    }) ?? assert.fail(`there is no ${marker}`);
  const y = isAbstaining ? shape.top : (shape.top + shape.bottom) / 2;
  return { left: shape.left, right: shape.right, y, order };
}

/** Asserts that one paper goes in at its mouth and is never seen below it. */
function _assertDropsBehindMouth({
  drawn,
  index,
  isAbstaining,
}: Readonly<{
  drawn: readonly BallotFrame[];
  index: number;
  isAbstaining: boolean;
}>): void {
  const seen = drawn.flatMap((frame) => {
    const paper = frame.residentPapers.find(({ key }) => {
      return key === String(index);
    });
    return paper?.ink
      ? [
          {
            ...paper,
            ink: paper.ink,
            mouth: _getMouth({ frame, isAbstaining }),
          },
        ]
      : [];
  });
  assert.ok(seen.length > 0, `paper ${index} was never seen`);
  seen.forEach(({ sheet, ink, mouth }) => {
    assert.ok(ink.bottom <= mouth.y + 1e-6, `paper ${index} shows`);
    if (sheet.bottom > mouth.y) {
      assert.ok(sheet.left >= mouth.left && sheet.right <= mouth.right);
      assert.equal(ink.bottom, mouth.y, `paper ${index} ends above the mouth`);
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
      const isAbstaining = projectId === null;
      _assertDropsBehindMouth({ drawn, index, isAbstaining });
    });
    assert.ok(
      drawn.at(-1)!.residentPapers.every(({ ink }) => {
        return ink === undefined;
      }),
    );
  });
});

INPUT_NAMES.forEach((name) => {
  test(`no cast paper ever paints on another: ${name}`, () => {
    const input = INPUTS[name];
    getQuarterFrames({ from: 36, to: ANONYMOUS_FROM }).forEach((frame) => {
      const { residentPapers } = getBallotFrame({ frame, input });
      assertPapersApart({ papers: residentPapers, label: `f${frame}` });
    });
  });

  test(`no mark, ID or hand is in sight between casting and counting: ${name}`, () => {
    const input = INPUTS[name];
    const final = new Map(
      getBallotFrame({ frame: 150, input }).tallyPapers.map((paper) => {
        return [paper.key, JSON.stringify(paper.sheet)];
      }),
    );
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
        assert.ok(
          paper && JSON.stringify(paper.sheet) === final.get(paper.key),
          `f${frame}: ${text.label} is read before it is counted`,
        );
      });
    });
  });
});

test("a cast paper passes in front of the lid down to the slot", () => {
  const { shapes, residentPapers } = getBallotFrame({
    frame: 49.5,
    input: INPUTS.default,
  });
  const [lid] = shapes.filter(({ markers }) => {
    return "data-ballot-lid" in markers;
  });
  const [paper] = residentPapers.filter(({ sheet }) => {
    return sheet.bottom > lid.shape.top;
  });
  assert.ok(paper?.ink, "no paper is on its way through");
  assert.ok(paper.order > lid.order, "the lid hides the paper");
  assert.ok(paper.ink.bottom > lid.shape.top + 5);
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
