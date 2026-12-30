import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { registerStockPresetAssertions } from "../../../../tests/helpers/registerStockPresetAssertions";
import { SvgAttributes } from "../../../../tests/helpers/SvgAttributes";
import {
  getBoxFromPoints,
  getMarkedShapes,
  getReachAtX,
  getSedimentFrameFromMarkup,
  type Box,
  type PaintedShape,
} from "./__tests__/SedimentPaint";
import { ContourSedimentRetention } from "./ContourSedimentRetention";
import {
  DEFAULT_INPUT,
  CHANGED_INPUT,
  fixtures,
  invalidInputs,
} from "./ContourSedimentRetention.fixtures";
import type { PresetAssertions } from "../../../../tests/helpers/registerStockPresetAssertions";

function _render({
  frame,
  input = DEFAULT_INPUT,
}: Readonly<{ frame: number; input?: typeof DEFAULT_INPUT }>) {
  return renderToStaticMarkup(
    createElement(
      "svg",
      {},
      createElement(ContourSedimentRetention, {
        frame,
        input,
        accent: "#78d4bc",
        id: "test",
      }),
    ),
  );
}
test("changed authored quantities reach their visible conserved destination", () => {
  const markup = _render({ frame: 150, input: CHANGED_INPUT });
  const attributes = SvgAttributes.fromMarker({ markup, marker: "exported" });
  assert.equal(
    SvgAttributes.getNumberFromMarkup({ attributes, name: "data-quantity" }),
    8,
  );
  assert.notEqual(markup, _render({ frame: 24, input: CHANGED_INPUT }));
});

/** How far two readings of one edge may differ after rounding. */
const ROUNDING = 1e-12;

function _getShapes({
  markup,
  marker,
}: Readonly<{ markup: string; marker: string }>): PaintedShape[] {
  return getMarkedShapes({
    frame: getSedimentFrameFromMarkup(markup),
    marker: `data-${marker}`,
  });
}

/** The edges of everything drawn under one marker, or undefined for nothing. */
function _findBox(
  options: Readonly<{ markup: string; marker: string }>,
): Box | undefined {
  const points = _getShapes(options).flatMap(({ outlines }) => {
    return outlines.flat();
  });
  return points.length === 0 ? undefined : getBoxFromPoints(points);
}

function _getBox(options: Readonly<{ markup: string; marker: string }>): Box {
  const box = _findBox(options);
  assert.ok(box, `nothing drawn as ${options.marker}`);
  return box;
}

function _assertSame({
  actual,
  expected,
}: Readonly<{ actual: number; expected: number }>): void {
  assert.ok(
    Math.abs(actual - expected) < ROUNDING,
    `${actual} is not ${expected}`,
  );
}

test("the physical object changes place while preserving its intact extent", () => {
  const before = _getBox({
    markup: _render({ frame: 24 }),
    marker: "treatment",
  });
  const after = _getBox({
    markup: _render({ frame: 150 }),
    marker: "treatment",
  });
  assert.notEqual(before.left, after.left);
  _assertSame({
    actual: before.right - before.left,
    expected: after.right - after.left,
  });
  _assertSame({
    actual: before.bottom - before.top,
    expected: after.bottom - after.top,
  });
});

import { registerStockTextLayoutAssertions } from "../../../../tests/helpers/registerStockTextLayoutAssertions/registerStockTextLayoutAssertions";
import { contourSedimentRetentionContract } from "./ContourSedimentRetention.contract";
import { inputSchema, type Input } from "./ContourSedimentRetention.schema";

/** Frame the treatment is seated, and frame the masses are balanced. */
const SEATED_AT = 55;
const BALANCED_AT = 112;
/** Whole frames on which the deposit has settled, and the export has left. */
const SETTLED_AT = 84;
const EXITED_AT = 104;

function _getVisibleTexts({
  input,
  frame,
}: Readonly<{ input: Input; frame: number }>) {
  const incoming = input.sediment.mobilizedKg;
  const retained = input.sediment.retainedKg;
  const exported = incoming - retained;
  // An amount of zero has no sediment of its own and shows with the other.
  const retainedAt = retained > 0 ? SETTLED_AT : EXITED_AT;
  const exportedAt = exported > 0 ? EXITED_AT : SETTLED_AT;
  return [
    ...Object.values(input.boundary),
    ...Object.values(input.decision),
    ...(frame < SEATED_AT ? [] : [input.intervention.label]),
    input.copy.boundary,
    input.copy.mobilized,
    `${incoming} ${input.copy.unit}`,
    ...(frame < retainedAt
      ? []
      : [input.copy.retained, `${retained} ${input.copy.unit}`]),
    ...(frame < exportedAt
      ? []
      : [input.copy.exported, `${exported} ${input.copy.unit}`]),
    ...(frame < BALANCED_AT
      ? []
      : [`${incoming} = ${retained} + ${exported} ${input.copy.unit}`]),
    input.copy.disclaimer,
  ];
}
const options = {
  inputSchema,
  defaultInput: DEFAULT_INPUT,
  fixtures,
  invalidInputs,
  contract: contourSedimentRetentionContract,
  render: _render,
  excludedTextFields: [
    "id",
    "initialHostId",
    "finalHostId",
    "zoneId",
    "kind",
    "route",
    "stage",
    "assemblyShape",
    "overflowSide",
    "emptyHostState",
  ],
  getVisibleTexts: _getVisibleTexts,
  textFrames: [24, 72, SETTLED_AT, EXITED_AT, 150],
} satisfies PresetAssertions<Input>;
registerStockPresetAssertions(options);
registerStockTextLayoutAssertions(options);

function _getQuarterFrames({
  from,
  to,
}: Readonly<{ from: number; to: number }>): number[] {
  return Array.from({ length: (to - from) / 0.25 + 1 }, (_, index) => {
    return from + index * 0.25;
  });
}

test("the steward stays in contact with the treatment throughout placement", () => {
  _getQuarterFrames({ from: 24, to: SEATED_AT }).forEach((frame) => {
    const markup = _render({ frame });
    const treatment = _getBox({ markup, marker: "treatment" });
    const hand = _getBox({ markup, marker: "hand" });
    _assertSame({
      actual: (hand.left + hand.right) / 2,
      expected: treatment.left,
    });
    _assertSame({
      actual: (hand.top + hand.bottom) / 2,
      expected: treatment.top + 12,
    });
    const head = _getBox({ markup, marker: "steward-head" });
    _assertSame({
      actual: (head.left + head.right) / 2,
      expected: treatment.left - 35,
    });
    assert.ok(head.top > 100);
    assert.ok(treatment.bottom < 380);
  });
});

test("settled retained material stays upstream while export remains past the boundary without its tray", () => {
  fixtures.forEach(({ input }) => {
    const markup = _render({ frame: 150, input });
    const { mobilizedKg, retainedKg } = input.sediment;
    const exportedKg = mobilizedKg - retainedKg;
    const retained = _findBox({ markup, marker: "retained-ribbon" });
    const exported = _findBox({ markup, marker: "exported-ribbon" });
    // A branch that carries nothing leaves no mark at all.
    assert.equal(retained === undefined, retainedKg === 0);
    assert.equal(exported === undefined, exportedKg === 0);
    if (retained) {
      _assertSame({ actual: retained.right, expected: 510 });
    }
    if (exported) {
      assert.ok(exported.left > 750);
    }
    const retainedWidth = retained ? retained.right - retained.left : 0;
    const exportedWidth = exported ? exported.right - exported.left : 0;
    _assertSame({
      actual: retainedWidth / 160 + exportedWidth / 130,
      expected: 1,
    });
    assert.equal(markup.includes("data-export-tray="), input.showExportTray);
    assert.ok(markup.includes(`aria-label="${exportedKg} ${input.copy.unit}"`));
    const alternate = {
      ...input,
      intervention: {
        ...input.intervention,
        kind:
          input.intervention.kind === "stone-bund"
            ? ("vegetated-strip" as const)
            : ("stone-bund" as const),
      },
    };
    assert.deepEqual(
      _getShapes({
        markup: _render({ frame: 150, input: alternate }),
        marker: "retained-ribbon",
      }),
      _getShapes({ markup, marker: "retained-ribbon" }),
    );
  });
});

test("the complete intervention caption clears the slope and quantity captions", () => {
  const markup = _render({ frame: 150, input: fixtures[2].input });
  const label = markup.match(
    /<text[^>]* x="365" y="(\d+)"[^>]*>(.*?)<\/text>/,
  )!;
  const baseline = Number(label[1]);
  const bottom =
    baseline +
    [...label[2].matchAll(/dy="([^"]+)"/g)].reduce((sum, match) => {
      return sum + Number(match[1]);
    }, 0) +
    3.6;
  assert.ok(baseline - 12 > 415);
  assert.ok(bottom < 470 - 12);
});

test("the entire exported ribbon clears the placed treatment while retained material stops against it", () => {
  fixtures.forEach(({ input }) => {
    _getQuarterFrames({ from: SEATED_AT + 1, to: BALANCED_AT - 1 }).forEach(
      (frame) => {
        const markup = _render({ frame, input });
        const treatment = _getBox({ markup, marker: "treatment" });
        const retained = _findBox({ markup, marker: "retained-ribbon" });
        assert.ok(
          !retained || retained.right <= treatment.left + ROUNDING,
          `deposit enters the treatment at ${frame}`,
        );
        [
          ..._getShapes({ markup, marker: "incoming-ribbon" }),
          ..._getShapes({ markup, marker: "exported-ribbon" }),
        ].forEach((ribbon) => {
          const isAcross =
            ribbon.right > treatment.left && ribbon.left < treatment.right;
          assert.ok(
            !isAcross ||
              [treatment.left, treatment.left + 12, treatment.right].every(
                (x) => {
                  const reach = getReachAtX({ shape: ribbon, x });
                  return !reach || reach.bottom <= treatment.top;
                },
              ),
            `ribbon intersects treatment at ${frame}`,
          );
        });
      },
    );
  });
});
