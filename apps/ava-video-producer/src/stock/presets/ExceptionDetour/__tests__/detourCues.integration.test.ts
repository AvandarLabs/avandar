/** Nothing before its cue on either side, and the theme's own sizes. */
import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  draw,
  getInputNames,
  getPart,
  getWords,
  INPUTS,
  readFrame,
  themeNames,
} from "./detourStage";

/** Stretches in which the picture stands still, up to the next cue. */
const REST = [
  { from: 30, to: 30.75 },
  { from: 52, to: 52.75 },
  { from: 73, to: 73.75 },
  { from: 126, to: 149 },
];

themeNames.forEach((themeName) => {
  test(`nothing changes before the next cue under ${themeName}`, () => {
    [INPUTS.default, INPUTS.above].forEach((input) => {
      REST.forEach(({ from, to }) => {
        const resting = draw({ frame: from, input, themeName });
        getQuarterFrames({ from, to }).forEach((frame) => {
          assert.equal(draw({ frame, input, themeName }), resting, `f${frame}`);
        });
      });
    });
  });
});

themeNames.forEach((themeName) => {
  test(`no line waits undrawn for the case to depart under ${themeName}`, () => {
    // Chromium paints dots at the far end of a line whose dash is slid off it.
    [INPUTS.default, INPUTS.above].forEach((input) => {
      getQuarterFrames({ from: 31, to: 73.75 }).forEach((frame) => {
        const markup = draw({ frame, input, themeName });
        assert.ok(!markup.includes("stroke-dashoffset"), `f${frame}`);
        assert.ok(!markup.includes("data-exception-route"), `f${frame}`);
      });
    });
  });
});

/** How many labels of an input read like its case. */
function _countUses({
  rule,
  exception,
  caseLabel,
  pathLabels,
}: Readonly<(typeof INPUTS)["default"]>): number {
  return [
    caseLabel,
    rule.label,
    rule.outcome,
    exception.condition,
    exception.outcome,
    pathLabels.standard,
    pathLabels.exception,
  ].filter((label) => {
    return label === caseLabel;
  }).length;
}

themeNames.forEach((themeName) => {
  test(`every input docks on f118 and names the case once under ${themeName}`, () => {
    // A hand-drawn border strays by up to 1.5 units, a drawn one by none.
    const isRough = ["rough-lines", "wildest-lines"].includes(themeName);
    const least = isRough ? -1.5 : 0.25;
    getInputNames(themeName).forEach((name) => {
      const input = INPUTS[name];
      [115, 116, 117, 117.25, 117.5, 117.75, 118, 118.25, 122].forEach(
        (frame) => {
          const read = readFrame({ frame, input, themeName });
          const card = getPart(read, "data-exception-card")!;
          const gap = card.left - getPart(read, "data-moving-case")!.right;
          const where = `${name} f${frame}: ${gap}`;
          assert.ok(frame < 118 ? gap > least : Math.abs(gap) <= 1.5, where);
          const named = getWords(read).filter(({ label }) => {
            return label === input.caseLabel;
          });
          // Dense labels share their words, so count all that are the same.
          assert.equal(named.length, _countUses(input), where);
          assert.equal(named[0].opacity, 1, where);
          // It stands at the gate until the case is at the card.
          const place = frame < 118 ? "gate" : "card";
          assert.ok(read.markup.includes(`data-case-name="${place}"`), where);
        },
      );
    });
  });
});

themeNames.forEach((themeName) => {
  test(`the trace ends under the case under ${themeName}`, () => {
    getQuarterFrames({ from: 74, to: 119 }).forEach((frame) => {
      const { marker, traceEnd } = readFrame({
        frame,
        input: INPUTS.above,
        themeName,
      });
      assert.ok(traceEnd);
      const distance = Math.hypot(marker.x - traceEnd.x, marker.y - traceEnd.y);
      const isRough = ["rough-lines", "wildest-lines"].includes(themeName);
      assert.ok(distance <= (isRough ? 2.2 : 1), `f${frame}: ${distance}`);
    });
  });
});

/** The type size a label is painted in. */
function _getSize({
  themeName,
  label,
}: Readonly<{ themeName: string; label: string }>): number {
  return readFrame({
    frame: 149,
    input: INPUTS.default,
    themeName,
  }).texts.find(propEq("label", label))!.fontSize;
}

test("each label follows its step of the type scale as far as it fits", () => {
  const { rule, exception, caseLabel, pathLabels } = INPUTS.default;
  [
    { step: "6xl", label: rule.label, size: 24 },
    { step: "xl", label: rule.outcome, size: 18 },
    { step: "xl", label: exception.outcome, size: 18 },
    { step: "xl", label: caseLabel, size: 18 },
    { step: "md", label: pathLabels.standard, size: 16 },
    { step: "md", label: pathLabels.exception, size: 16 },
    { step: "md", label: exception.condition, size: 16 },
  ].forEach(({ step, label, size }) => {
    assert.equal(_getSize({ themeName: "classic", label }), size, label);
    const largest = _getSize({ themeName: `font-step-${step}-at-96`, label });
    assert.ok(largest > size, `${label}: ${largest}`);
    // No fitted type is larger than 32, whatever the step says.
    [36, 40].forEach((step96) => {
      const themeName = `font-step-${step}-at-${step96}`;
      assert.equal(_getSize({ themeName, label }), largest, label);
    });
  });
});

test("the card's border follows the theme's lines and keeps its place", () => {
  const read = (themeName: string) => {
    const frame = readFrame({ frame: 100, input: INPUTS.default, themeName });
    const markup = frame.markup.split("data-exception-card=")[1];
    return {
      card: getPart(frame, "data-exception-card"),
      border: Number(
        markup.match(/<rect[^>]*stroke-width="([^"]*)"/)?.[1] ?? 1,
      ),
    };
  };
  const plain = read("classic");
  assert.equal(plain.border, 1);
  ["heavy-lines", "thickest-lines"].forEach((themeName) => {
    const heavy = read(themeName);
    assert.ok(heavy.border > 2);
    assert.deepEqual(heavy.card, plain.card);
  });
});
