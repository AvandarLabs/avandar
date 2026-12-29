/** Papers reach their lanes without crossing a heading or a paper. */
import assert from "node:assert/strict";
import test from "node:test";
import { assertPapersApart } from "./assertPapersApart";
import { getSharedBox } from "./ballotPaint";
import {
  getBallotFrame,
  getSampledFrames,
  INPUT_NAMES,
  INPUTS,
  type BallotFrame,
} from "./ballotStage";

function _assertNoSharedInk({
  frame,
  label,
}: Readonly<{ frame: BallotFrame; label: string }>): void {
  frame.tallyPapers.forEach(({ key, ink }) => {
    frame.headings.forEach((heading) => {
      assert.ok(
        !ink || !getSharedBox(ink, heading),
        `${label}: paper ${key} is on ${heading.label}`,
      );
    });
  });
}

INPUT_NAMES.forEach((name) => {
  test(`no moving paper ever touches a heading: ${name}`, () => {
    getSampledFrames({ from: 77, to: 146 }).forEach((frame) => {
      _assertNoSharedInk({
        frame: getBallotFrame({ frame, input: INPUTS[name] }),
        label: `f${frame}`,
      });
    });
  });

  test(`no paper ever paints on another: ${name}`, () => {
    getSampledFrames({ from: 77, to: 150 }).forEach((frame) => {
      assertPapersApart({
        papers: getBallotFrame({ frame, input: INPUTS[name] }).tallyPapers,
        label: `f${frame}`,
      });
    });
  });
});
