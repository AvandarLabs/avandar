import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { CatchmentUnionGaps } from "./CatchmentUnionGaps";
import {
  defaultInput,
  fixtures,
  invalidInputs,
  changedInput,
} from "./CatchmentUnionGaps.fixtures";

test("default catchment hold frame reports three covered households out of four", () => {
  const markup = _render({ frame: 150 });
  assert.match(markup, /data-covered="3"/);
  assert.match(markup, /data-denominator="4"/);
});

import { registerStockPresetAssertions } from "../../../../tests/helpers/registerStockPresetAssertions";
import { registerStockTextLayoutAssertions } from "../../../../tests/helpers/registerStockTextLayoutAssertions/registerStockTextLayoutAssertions";
import { SvgAttributes } from "../../../../tests/helpers/SvgAttributes";
import { catchmentUnionGapsContract } from "./CatchmentUnionGaps.contract";
import { inputSchema, type Input } from "./CatchmentUnionGaps.schema";

function _assertCoincidentHouseholdCount(): void {
  [defaultInput, changedInput].forEach((input) => {
    return assert.equal(
      (_render({ frame: 150, input: input }).match(/data-household=/g) ?? [])
        .length,
      4,
    );
  });
}

function _assertOutsideHouseholdEmphasis(outside: Readonly<Input>): void {
  assert.equal(
    (
      _render({ frame: 150, input: outside }).match(
        /data-uncovered-emphasis=/g,
      ) ?? []
    ).length,
    4,
  );
}

function _render({
  frame,
  input = defaultInput,
}: Readonly<{ frame: number; input?: Input }>): string {
  return renderToStaticMarkup(
    createElement(
      "svg",
      {},
      createElement(CatchmentUnionGaps, {
        frame,
        input,
        accent: "#46dbc9",
        id: "packet17",
      }),
    ),
  );
}
function _getVisibleTexts({
  input,
  frame,
}: Readonly<{ input: Input; frame: number }>): string[] {
  return [
    ...input.catchments.map(prop("label")),
    ...input.households.map(prop("label")),
    input.copy.context,
    input.copy.overlap,
    ...(frame >= 72 ? [input.copy.covered] : []),
    ...(frame >= 88 ? [input.copy.uncovered] : []),
    ...(frame >= 106 ? [input.copy.total, input.copy[input.measure]] : []),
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
  contract: catchmentUnionGapsContract,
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
test("union membership counts a coincident record once and recomputes after removing a catchment", () => {
  assert.match(
    _render({ frame: 150, input: { ...defaultInput, measure: "members" } }),
    /data-covered="6" data-denominator="8"/,
  );
  assert.match(
    _render({ frame: 150, input: changedInput }),
    /data-covered="5" data-denominator="8"/,
  );
  _assertCoincidentHouseholdCount();
  const duplicate = inputSchema.parse({
    ...defaultInput,
    catchments: [
      defaultInput.catchments[0],
      { ...defaultInput.catchments[0], id: "duplicate" },
    ],
    households: defaultInput.households.map((home, index) => {
      return {
        ...home,
        x: 20,
        y: 30,
        id: String(index),
      };
    }),
  });
  assert.match(
    _render({ frame: 150, input: duplicate }),
    /data-covered="4" data-denominator="4"/,
  );
  const outside = {
    ...duplicate,
    households: duplicate.households.map((home) => {
      return { ...home, x: 99, y: 99 };
    }),
  };
  assert.match(
    _render({ frame: 150, input: outside }),
    /data-covered="0" data-denominator="4"/,
  );
  _assertOutsideHouseholdEmphasis(outside);
});
test("one shared shade and edge remain while homes stay in place", () => {
  const setup = _render({ frame: 0, input: changedInput });
  const hold = _render({ frame: 150, input: changedInput });
  assert.doesNotMatch(setup, /data-union-fill|data-union-boundary/);
  assert.match(hold, /<g opacity="1"><rect data-union-fill=""/);
  assert.equal(hold.match(/data-union-fill/g)?.length, 1);
  assert.match(
    SvgAttributes.fromMarker({ markup: hold, marker: "union-boundary" }),
    /filter="url\(#[^)]+-edge\)"/,
  );
  assert.match(
    SvgAttributes.fromMarker({ markup: hold, marker: "original-outlines" }),
    /opacity="0"/,
  );
  assert.equal(
    SvgAttributes.fromMarker({ markup: setup, marker: "home-anchor" }),
    SvgAttributes.fromMarker({ markup: hold, marker: "home-anchor" }),
  );
});
test("catchment schemas reject boundary homes, invalid rings and duplicate IDs", () => {
  const rejected = [
    {
      ...defaultInput,
      households: defaultInput.households.map((home, index) => {
        return index ? home : { ...home, x: 5, y: 30 };
      }),
    },
    {
      ...defaultInput,
      catchments: [
        {
          ...defaultInput.catchments[0],
          polygon: [
            [0, 0],
            [10, 10],
            [0, 10],
            [10, 0],
          ],
        },
      ],
    },
    {
      ...defaultInput,
      households: [defaultInput.households[0], defaultInput.households[0]],
    },
    {
      ...defaultInput,
      households: defaultInput.households.map((home) => {
        return {
          ...home,
          members: 0,
        };
      }),
    },
  ];
  rejected.forEach((input) => {
    return assert.equal(inputSchema.safeParse(input).success, false);
  });
});
test("dense outside marks stay clear of their names", () => {
  const { input } = fixtures[2];
  const households = input.households.map((home) => {
    return { ...home, x: 99, y: 99 };
  });
  [0, 72, 108, 150].forEach((frame) => {
    const markup = _render({ frame, input: { ...input, households } });
    assert.equal((markup.match(/data-household=/g) ?? []).length, 12);
    const marks = [
      ...markup.matchAll(
        /data-uncovered-emphasis="[^"]*"><g><rect x="([\d.]+)"[^>]* width="([\d.]+)"/g,
      ),
    ];
    assert.equal(marks.length, frame < 88 ? 0 : 12);
    const label = markup.match(/<text aria-label="M{20}"[^>]+>/)?.[0];
    assert.ok(label);
    marks.forEach(([, x, width]) => {
      assert.ok(
        Number(x) + Number(width) + 1 <
          SvgAttributes.getNumberFromMarkup({ attributes: label, name: "x" }),
      );
    });
  });
});
