import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ParcelSetbackInset } from "./ParcelSetbackInset";
import {
  defaultInput,
  fixtures,
  invalidInputs,
} from "./ParcelSetbackInset.fixtures";

test("default parcel hold frame reports a 27 by 52 envelope", () => {
  const markup = _render({ frame: 150 });
  assert.match(markup, /data-envelope-width="27" data-envelope-height="52"/);
});

import { registerStockPresetAssertions } from "../../../../tests/helpers/registerStockPresetAssertions";
import { registerStockTextLayoutAssertions } from "../../../../tests/helpers/registerStockTextLayoutAssertions/registerStockTextLayoutAssertions";
import { SvgAttributes } from "../../../../tests/helpers/SvgAttributes";
import { parcelSetbackInsetContract } from "./ParcelSetbackInset.contract";
import { inputSchema, type Input } from "./ParcelSetbackInset.schema";

function _render({
  frame,
  input = defaultInput,
}: Readonly<{ frame: number; input?: Input }>): string {
  return renderToStaticMarkup(
    createElement(
      "svg",
      {},
      createElement(ParcelSetbackInset, {
        frame,
        input,
        accent: "#46dbc9",
        id: "packet17",
      }),
    ),
  );
}
/** The words of a frame. The building and an empty plot say theirs later. */
function _getVisibleTexts({
  input,
  frame,
}: Readonly<{ input: Input; frame: number }>): string[] {
  const { parcels, setback, structure, copy } = input;
  const hasEmptyAnswer = parcels.some(({ width, height }, index) => {
    const isEmpty = Math.min(width, height) <= 2 * setback;
    return isEmpty && frame >= 76 + index * 9;
  });
  return [
    ...parcels.map(prop("label")),
    ...(frame >= 103 ? [structure.label] : []),
    copy.context,
    copy.parcel,
    copy.envelope,
    copy.clearance,
    copy.unit,
    ...(hasEmptyAnswer ? [copy.empty] : []),
  ];
}
const EXCLUDED_TEXT_FIELDS: string[] = [
  "id",
  "stratumId",
  "parcelId",
  "onsetBinId",
  "focusedBinId",
  "investigationCaseIds",
  "selectedSiteIds",
  "measure",
  "gapEmphasis",
];
registerStockPresetAssertions({
  inputSchema,
  defaultInput,
  fixtures,
  invalidInputs,
  contract: parcelSetbackInsetContract,
  render: _render,
  excludedTextFields: EXCLUDED_TEXT_FIELDS,
  getVisibleTexts: _getVisibleTexts,
  textFrames: [24, 72, 150],
});
registerStockTextLayoutAssertions({
  inputSchema,
  fixtures,
  render: _render,
  excludedTextFields: EXCLUDED_TEXT_FIELDS,
  getVisibleTexts: _getVisibleTexts,
});
/** The numbers that a marked box is drawn with, by attribute. */
function _getBox({
  marker,
  frame,
  input,
}: Readonly<{ marker: string; frame: number; input?: Input }>) {
  const attributes = SvgAttributes.fromMarker({
    markup: _render({ frame, input }),
    marker,
  });
  const [x, y, width, height] = ["x", "y", "width", "height"].map((name) => {
    return SvgAttributes.getNumberFromMarkup({ attributes, name });
  });
  return { x, y, width, height };
}

test("every envelope side moves inward equally at one scale while the footprint stays in its place", () => {
  const plot = _getBox({ marker: "original-parcel", frame: 39 });
  const late = _getBox({ marker: "envelope", frame: 150 });
  assert.deepEqual(plot, { x: 83, y: 201, width: 119, height: 204 });
  assert.ok(Math.abs(late.x - plot.x - 4 * 3.4) < 1e-9);
  assert.ok(Math.abs(late.y - plot.y - 4 * 3.4) < 1e-9);
  assert.ok(Math.abs(late.width - 27 * 3.4) < 1e-9);
  assert.ok(Math.abs(late.height - 52 * 3.4) < 1e-9);
  const marker = "structure-footprint";
  assert.deepEqual(
    _getBox({ marker, frame: 113 }),
    _getBox({ marker, frame: 150 }),
  );
});
test("zero setback and exact fits are accepted while full-footprint overflow is rejected", () => {
  const exact = inputSchema.parse({
    ...defaultInput,
    structure: { ...defaultInput.structure, width: 27, height: 50 },
    placement: { ...defaultInput.placement, centerY: 45 },
  });
  assert.match(
    _render({ frame: 150, input: exact }),
    /data-envelope-width="27"/,
  );
  assert.equal(
    inputSchema.safeParse({
      ...exact,
      structure: { ...exact.structure, width: 28 },
    }).success,
    false,
  );
  const zero = inputSchema.parse({ ...defaultInput, setback: 0 });
  assert.match(
    _render({ frame: 150, input: zero }),
    /data-envelope-width="35" data-envelope-height="60"/,
  );
  const exhausted = inputSchema.parse({
    ...defaultInput,
    parcels: [
      { ...defaultInput.parcels[0], width: 5, height: 5 },
      defaultInput.parcels[1],
    ],
  });
  assert.match(
    _render({ frame: 150, input: exhausted }),
    /data-envelope-width="0" data-envelope-height="0"/,
  );
  assert.match(
    _render({ frame: 150, input: exhausted }),
    /aria-label="No remaining envelope"/,
  );
});
test("dimension toggles cover original, inset and footprint rectangles without hiding clearance", () => {
  assert.equal(
    (_render({ frame: 150 }).match(/data-dimension-ticks=/g) ?? []).length,
    2,
  );
  const hidden = _render({
    frame: 150,
    input: { ...defaultInput, showDimensions: false },
  });
  assert.doesNotMatch(hidden, /data-dimension-ticks=/);
  assert.equal((hidden.match(/data-original-parcel=/g) ?? []).length, 2);
  [112, 121, 150].forEach((frame) => {
    const { x, y, width, height } = _getBox({
      marker: "structure-footprint",
      frame,
    });
    assert.ok(x >= 66 && x + width <= 406);
    assert.ok(y >= 150 && y + height <= 490);
  });
});

import { SvgTextEnvelopes } from "../../../../tests/helpers/SvgPaintAssertions/SvgTextEnvelopes";

type TextBox = {
  text: string;
  left: number;
  right: number;
  top: number;
  bottom: number;
};
function _getTextBoxes(markup: string): TextBox[] {
  return SvgTextEnvelopes.getTextElementEnvelopesFromFragment(markup).map(
    (envelope) => {
      assert.ok(
        envelope.lines.length > 0,
        "Expected explicit emitted FitText lines",
      );
      return {
        text: envelope.text,
        left: envelope.left,
        right: envelope.right,
        top: envelope.top,
        bottom: envelope.bottom,
      };
    },
  );
}
function _assertTextSeparation(markup: string): void {
  const boxes = _getTextBoxes(markup);
  boxes.forEach((first, index) => {
    return boxes.slice(index + 1).forEach((second) => {
      assert.ok(
        first.right <= second.left ||
          second.right <= first.left ||
          first.bottom <= second.top ||
          second.bottom <= first.top,
        `Overlapping emitted text bounds: ${JSON.stringify(first)} and ${JSON.stringify(second)}`,
      );
    });
  });
}
const longNumericInput: ReturnType<typeof inputSchema.parse> =
  inputSchema.parse({
    ...defaultInput,
    setback: 4.123456789012345,
    parcels: defaultInput.parcels.map((parcel) => {
      return {
        ...parcel,
        width: 35.12345678901234,
        height: 60.12345678901234,
      };
    }),
  });
const emptyEnvelopeInput: ReturnType<typeof inputSchema.parse> =
  inputSchema.parse({
    ...fixtures[2].input,
    parcels: fixtures[2].input.parcels.map((parcel, index) => {
      return index === 1
        ? parcel
        : { ...parcel, width: 5.123456789012345, height: 5.123456789012345 };
    }),
    copy: {
      ...fixtures[2].input.copy,
      empty: `${"W".repeat(13)} ${"W".repeat(13)} ${"W".repeat(12)}`,
    },
  });
[
  { id: "default", input: defaultInput },
  { id: "dense", input: fixtures[2].input },
  { id: "long numeric", input: longNumericInput },
  { id: "empty envelope", input: emptyEnvelopeInput },
].forEach(({ id, input }) => {
  return test(`parcel ${id} labels have separate emitted text bounds`, () => {
    [0, 36, 72, 76, 108, 150, 179].forEach((frame) => {
      return _assertTextSeparation(_render({ frame: frame, input: input }));
    });
  });
});
