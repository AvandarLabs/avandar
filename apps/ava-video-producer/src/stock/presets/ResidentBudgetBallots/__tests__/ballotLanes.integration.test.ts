/** Papers reach their lanes without crossing a heading or a paper. */
import assert from "node:assert/strict";
import test from "node:test";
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

  test(`no paper lands on or passes over a counted one: ${name}`, () => {
    const input = INPUTS[name];
    const final = new Map(
      getBallotFrame({ frame: 150, input }).tallyPapers.map((paper) => {
        return [paper.key, paper];
      }),
    );
    getSampledFrames({ from: 108, to: 150 }).forEach((frame) => {
      const { tallyPapers } = getBallotFrame({ frame, input });
      const settled = tallyPapers.filter(({ key, sheet }) => {
        return JSON.stringify(final.get(key)?.sheet) === JSON.stringify(sheet);
      });
      settled.forEach((paper) => {
        tallyPapers.forEach((other) => {
          assert.ok(
            other.key === paper.key || !getSharedBox(other.sheet, paper.sheet),
            `f${frame}: ${other.key} is on ${paper.key}`,
          );
        });
      });
    });
  });
});
