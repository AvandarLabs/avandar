/** That each request is named, and its envelope tells whether it was served. */
import assert from "node:assert/strict";
import test from "node:test";
import { getLetterBoxFromDrawnText } from "../../PrivateCaseConversation/__tests__/getLetterBoxFromDrawnText";
import { getPaintedContrast } from "../../PrivateCaseConversation/__tests__/getPaintedContrast";
import { getSegmentsFromPath } from "../../PrivateCaseConversation/__tests__/getSegmentsFromPath";
import { INPUTS } from "./fundingInputs";
import {
  BUILT_IN_THEMES,
  getInkByData,
  getPartBox,
  getTheme,
  readFrame,
  themeNames,
  type FundingFrame,
} from "./fundingStage";
import type { Box } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import type { Input } from "../PooledDonorAllocation.schema";

/** The farthest a word may be from the tag it belongs to. */
const NEAR = 24;
/** How much more a served envelope has to stand out than a waiting one. */
const LEAD = 1.15;

/** Every place where one text is painted, from left to right. */
function _getBoxes({
  drawn,
  words,
}: Readonly<{ drawn: FundingFrame; words: string }>): Box[] {
  return drawn.texts
    .filter(({ label }) => {
      return label === words;
    })
    .map(getLetterBoxFromDrawnText)
    .sort((first, second) => {
      return first.left - second.left;
    });
}

/** The height that a box is in the middle of. */
function _getMiddle({ top, bottom }: Readonly<Box>): number {
  return (top + bottom) / 2;
}

/** "Request", then the number on its tag, then what the request is for. */
function _assertNamed({
  drawn,
  input,
  at,
}: Readonly<{ drawn: FundingFrame; input: Input; at: string }>): void {
  const words = _getBoxes({ drawn, words: "Request" });
  assert.equal(words.length, input.requests.length, `not every request ${at}`);
  input.requests.forEach(({ id, label }, index) => {
    const tag = getPartBox({
      ink: drawn.ink,
      name: "data-request-tag",
      value: id,
    });
    const [authored] = _getBoxes({ drawn, words: label });
    assert.ok(authored, `${label} is not whole ${at}`);
    const word = words[index];
    const [before, after] = [tag.left - word.right, authored.left - tag.right];
    assert.ok(before > 0 && before <= NEAR, `the word is ${before} off ${at}`);
    assert.ok(after > 0 && after <= NEAR, `its label is ${after} off ${at}`);
    const slant = Math.abs(_getMiddle(word) - _getMiddle(tag));
    assert.ok(slant <= 4, `the word of ${id} is ${slant} off its line ${at}`);
  });
}

themeNames.forEach((themeName) => {
  test(`each request says that it is one: ${themeName}`, () => {
    ["default", "three requests"].forEach((name) => {
      const input = INPUTS[name];
      const drawn = readFrame({ frame: 12, themeName, input });
      _assertNamed({ drawn, input, at: `with ${name}` });
    });
  });
});

test("a request is named from the first frame to the last, without totals", () => {
  const input = { ...INPUTS.default, showAllocationTotals: false };
  [0, 12, 75, 98, 150].forEach((frame) => {
    const drawn = readFrame({ frame, input });
    _assertNamed({ drawn, input, at: `on f${frame}` });
  });
});

/** How much the lines of an envelope stand out from the stage. */
function _getContrast({
  drawn,
  themeName,
  id,
}: Readonly<{ drawn: FundingFrame; themeName: string; id: string }>): number {
  const { groundFill: fill } = getTheme(themeName).semantic.color;
  const own = getInkByData({
    ink: drawn.ink,
    name: "data-envelope",
    value: id,
  });
  assert.ok(own.length > 1, `${id} has no lines`);
  return Math.min(
    ...own.slice(1).flatMap((line) => {
      const grounds =
        fill.type === "solid" ? [fill.color] : [fill.from, fill.to];
      return grounds.map((ground) => {
        return getPaintedContrast({
          fill: line.color,
          opacity: line.opacity,
          ground,
        });
      });
    }),
  );
}

BUILT_IN_THEMES.forEach((themeName) => {
  test(`a served envelope stands out more than a waiting one: ${themeName}`, () => {
    // The first batch has arrived, and the second one is on its way.
    const drawn = readFrame({ frame: 95, themeName, input: INPUTS.default });
    const [served, waiting] = ["food", "shelter"].map((id) => {
      return _getContrast({ drawn, themeName, id });
    });
    const found = `${served.toFixed(2)} against ${waiting.toFixed(2)}`;
    assert.ok(served >= LEAD * waiting, found);
  });
});

/** The area of a closed outline. Its sign tells which way around it runs. */
function _getSignedArea(outline: string): number {
  const points = getSegmentsFromPath(outline).flatMap(({ points: ends }) => {
    return ends;
  });
  return points.reduce((area, { x, y }, index) => {
    const after = points[(index + 1) % points.length];
    return area + x * after.y - after.x * y;
  }, 0);
}

test("nothing shows through the flap of an envelope", () => {
  // Where two outlines of one shape overlap, only the same way around fills.
  [12, 80, 95, 150].forEach((frame) => {
    const { markup } = readFrame({ frame, input: INPUTS.default });
    const envelopes = [
      ...markup.matchAll(
        /<g data-(?:envelope|legend="allocated")[^>]*><path[^>]* d="([^"]*)"/g,
      ),
    ];
    assert.equal(envelopes.length, INPUTS.default.requests.length + 1);
    envelopes.forEach(([, d]) => {
      const [front, flap] = d.split(/(?=M)/).map(_getSignedArea);
      assert.ok(front * flap > 0, `there is a hole in ${d} on f${frame}`);
    });
  });
});
