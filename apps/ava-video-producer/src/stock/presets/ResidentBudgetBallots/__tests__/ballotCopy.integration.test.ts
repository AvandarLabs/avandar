/** Long headings and IDs keep to their own places under the studio fonts. */
import assert from "node:assert/strict";
import test from "node:test";
import { isDefined } from "@avandar/utils";
import { getLineHeightInRoom } from "../ballotCopy/getLineHeightInRoom";
import { getSharedBox, type Box, type PaintedText } from "./ballotPaint";
import {
  getBallotFrame,
  getWritingArea,
  INPUTS,
  type BallotFrame,
} from "./ballotStage";
import type { Input } from "../ResidentBudgetBallots.schema";

const CANVAS: Box = { left: 0, top: 0, right: 960, bottom: 600 };

/** Every text at its longest, in one glyph, with all eight papers in a lane. */
function _makeLongestInput({
  glyph,
  tallyArrangement,
  projectId,
}: Readonly<{
  glyph: string;
  tallyArrangement: Input["tallyArrangement"];
  projectId: string | null;
}>): Input {
  const { dense } = INPUTS;
  const label = glyph.repeat(32);
  return {
    ...dense,
    tallyArrangement,
    closingNote: glyph.repeat(46),
    labels: {
      choices: label,
      box: label,
      tally: label,
      abstained: label,
      unit: label,
      example: label,
    },
    projects: dense.projects.map((project) => {
      return { ...project, label: glyph.repeat(26) };
    }),
    ballots: dense.ballots.map((_, index) => {
      return { id: `${glyph.repeat(15)}${index}`, projectId };
    }),
  };
}

function _assertInside({
  inner,
  outer,
  label,
}: Readonly<{ inner: Box; outer: Box; label: string }>): void {
  const { left, top, right, bottom } = inner;
  assert.deepEqual(
    getSharedBox(inner, outer),
    { left, top, right, bottom },
    label,
  );
}

/** What one text must keep clear of: other papers, people and symbols. */
function _getObstacles({
  frame: { residentPapers, tallyPapers, shapes },
  text,
}: Readonly<{ frame: BallotFrame; text: PaintedText }>): Box[] {
  return [
    ...residentPapers,
    ...tallyPapers.filter(({ key }) => {
      return key !== text.markers["data-ballot"];
    }),
    ...shapes.filter(({ tag, attributes }) => {
      return tag === "circle" || attributes.d !== undefined;
    }),
  ]
    .map(({ ink }) => {
      return ink;
    })
    .filter(isDefined);
}

function _assertTextInPlace({
  frame,
  text,
  label,
}: Readonly<{ frame: BallotFrame; text: PaintedText; label: string }>): void {
  const { boxFront, tallyPapers } = frame;
  _assertInside({ inner: text, outer: CANVAS, label });
  if ("data-ballot-box" in text.markers) {
    assert.ok(boxFront);
    _assertInside({ inner: text, outer: boxFront, label });
    return;
  }
  const paper = tallyPapers.find(({ key }) => {
    return key === text.markers["data-ballot"];
  });
  if (paper) {
    _assertInside({ inner: text, outer: getWritingArea(paper), label });
  }
  _getObstacles({ frame, text }).forEach((obstacle) => {
    assert.ok(!getSharedBox(text, obstacle), `${label} is covered`);
  });
}

/** Asserts that every text of three resting frames has its place alone. */
function _assertTextsApart(
  options: Readonly<{ input: Input; themeName: string }>,
): void {
  [30, 100, 150].forEach((frame) => {
    const drawn = getBallotFrame({ ...options, frame });
    drawn.texts.forEach((text, index) => {
      const label = `f${frame}: ${text.label}`;
      _assertTextInPlace({ frame: drawn, text, label });
      drawn.texts.slice(index + 1).forEach((other) => {
        assert.ok(!getSharedBox(text, other), `${label} is on ${other.label}`);
      });
    });
  });
}

[
  ["classic", "W"],
  ["classic", "@"],
  ["classic", "界"],
  ["avandar", "W"],
  ["avandar", "@"],
  ["figtree-studio", "W"],
  ["figtree-studio", "@"],
  ["inter-studio", "W"],
  ["inter-studio", "@"],
  ["data-line-height-3.5", "W"],
  ["data-line-height-3.5", "界"],
].forEach(([themeName, glyph]) => {
  test(`the longest ${glyph} texts stay apart: ${themeName}`, () => {
    (["stacks", "rows"] as const).forEach((tallyArrangement) => {
      ["bench", null].forEach((projectId) => {
        _assertTextsApart({
          themeName,
          input: _makeLongestInput({ glyph, tallyArrangement, projectId }),
        });
      });
    });
  });
});

test("a theme's line height gives way only where lines run out of room", () => {
  const room = 42;
  const gaps = 28;
  assert.equal(getLineHeightInRoom({ lineHeight: 1.4, gaps, room }), 1.4);
  assert.equal(getLineHeightInRoom({ lineHeight: 0.8, gaps, room }), 0.8);
  assert.equal(getLineHeightInRoom({ lineHeight: 3.5, gaps, room }), 1.5);
  assert.equal(getLineHeightInRoom({ lineHeight: 3.5, gaps: 0, room }), 3.5);
  assert.equal(getLineHeightInRoom({ lineHeight: 3.5, gaps, room: 7 }), 1.3);
  assert.equal(getLineHeightInRoom({ lineHeight: undefined, gaps, room }), 1.3);
});
