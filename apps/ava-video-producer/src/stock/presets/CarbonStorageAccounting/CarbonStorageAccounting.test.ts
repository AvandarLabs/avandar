import assert from "node:assert/strict";
import test from "node:test";
import { prop, propEq } from "@avandar/utils";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { registerStockPresetAssertions } from "../../../../tests/helpers/registerStockPresetAssertions";
import { registerStockTextLayoutAssertions } from "../../../../tests/helpers/registerStockTextLayoutAssertions/registerStockTextLayoutAssertions";
import { SvgAttributes } from "../../../../tests/helpers/SvgAttributes";
import { CarbonStorageAccounting } from "./CarbonStorageAccounting";
import { carbonStorageAccountingContract } from "./CarbonStorageAccounting.contract";
import {
  DEFAULT_INPUT,
  CHANGED_INPUT,
  fixtures,
  invalidInputs,
  DENSE_INPUT,
  MINIMUM_INPUT,
} from "./CarbonStorageAccounting.fixtures";
import { inputSchema, type Input } from "./CarbonStorageAccounting.schema";

/** What each fixture stores, emits and has left, added up by hand. */
const AMOUNTS: Record<
  string,
  { retained: number; emissions: number; net: number }
> = {
  default: { retained: 11, emissions: 2, net: 9 },
  minimum: { retained: 5e-324, emissions: 0, net: 5e-324 },
  dense: {
    retained: 0.0000010000000000000002,
    emissions: 2000.000001,
    net: -2000,
  },
  changed: { retained: 0, emissions: 6, net: -6 },
  allReleased: { retained: 0, emissions: 0, net: 0 },
  fractionalNegative: {
    retained: 0.0000010000000000000002,
    emissions: 0.0000020000000000000003,
    net: -0.0000010000000000000002,
  },
};

function _render({
  frame,
  input = DEFAULT_INPUT,
}: Readonly<{ frame: number; input?: typeof DEFAULT_INPUT }>): string {
  return renderToStaticMarkup(
    createElement(CarbonStorageAccounting, {
      frame,
      input,
      accent: "#9fefca",
      id: "test",
    }),
  );
}
test("physical retained and separate net accounting preserve subtraction", () => {
  const markup = _render({ frame: 150 });
  assert.match(markup, /data-retained="11"/);
  assert.match(markup, /data-net="9"/);
  assert.match(markup, /data-emissions="2"/);
});

test("changed authored input emits its physical scene", () => {
  assert.notEqual(
    renderToStaticMarkup(
      createElement(CarbonStorageAccounting, {
        frame: 150,
        input: CHANGED_INPUT,
        accent: "#9fefca",
        id: "test",
      }),
    ),
    "",
  );
});

test("negative, all-released, tiny positive and zero-operation inputs retain exact physical and signed accounting values", () => {
  fixtures.forEach(({ id, input }) => {
    const { retained, emissions: operations, net: left } = AMOUNTS[id];
    const markup = _render({ frame: 150, input: input });
    const store = markup.match(/<g data-retained[^>]*>/);
    const emissions = markup.match(/<g data-emissions[^>]*>/);
    const net = markup.match(/<g data-net[^>]*>/);
    assert.ok(store && emissions);
    _assertNegativeAllReleasedTinyPositiveAndDataRetained({ store, retained });
    assert.equal(
      SvgAttributes.getNumberFromMarkup({
        attributes: emissions[0],
        name: "data-emissions",
      }),
      operations,
    );
    if (input.showNetAccounting) {
      assert.ok(net);
      assert.equal(
        SvgAttributes.getNumberFromMarkup({
          attributes: net[0],
          name: "data-net",
        }),
        left,
      );
    }
    const hidden = _render({
      frame: 150,
      input: { ...input, showNetAccounting: false },
    });
    assert.doesNotMatch(hidden, /data-net=/);
    assert.match(hidden, /data-emissions/);
    assert.match(hidden, /data-boundary/);
    _assertNegativeAllReleasedTinyPositiveAndDataOperatorArm(input);
    _assertNegativeAllReleasedTinyPositiveAndDataOperationRibbon(input);
    assert.match(markup, /data-retained-ribbon/);
    assert.match(markup, /data-released-ribbon/);
  });
  assert.match(_render({ frame: 150, input: CHANGED_INPUT }), /data-net="-6"/);
});

function _assertBudgetValueCell({
  markup,
  value,
  index,
}: Readonly<{ markup: string; value: number; index: number }>): void {
  const net = markup.slice(markup.indexOf("data-operation-ribbon"));
  const cell = [...net.matchAll(/<text ([^>]*)>(.*?)<\/text>/g)].find(
    ([, attributes, content]) => {
      return (
        SvgAttributes.getNumberFromMarkup({ attributes, name: "x" }) ===
          540 + index * 136 &&
        content.replaceAll(/<[^>]*>/g, "") === String(value)
      );
    },
  );
  assert.ok(cell, `${value}`);
  const bracket = markup.match(
    /data-net-bracket[^>]*><path d="M\S+ (\S+) V(\S+) /,
  );
  assert.ok(bracket);
  const y = SvgAttributes.getNumberFromMarkup({
    attributes: cell[1],
    name: "y",
  });
  const lastLine = [...cell[2].matchAll(/<tspan[^>]*dy="([^"]*)"/g)].reduce(
    (sum, [, step]) => {
      return sum + Number(step);
    },
    y,
  );
  assert.ok(y > Number(bracket[1]) && lastLine + 3.6 < Number(bracket[2]));
}

function _assertNegativeAllReleasedTinyPositiveAndDataRetained({
  store,
  retained,
}: Readonly<{
  store: NonNullable<RegExpMatchArray | null>;
  retained: number;
}>): void {
  assert.equal(
    SvgAttributes.getNumberFromMarkup({
      attributes: store[0],
      name: "data-retained",
    }),
    retained,
  );
}

function _assertNegativeAllReleasedTinyPositiveAndDataOperationRibbon(
  input: (typeof fixtures)[number]["input"],
): void {
  assert.equal(
    (
      _render({ frame: 150, input: input }).match(/data-operation-ribbon=/g) ??
      []
    ).length,
    input.operatingEmissions.length,
  );
}

function _assertNegativeAllReleasedTinyPositiveAndDataOperatorArm(
  input: (typeof fixtures)[number]["input"],
): void {
  const [resting, reaching] = [24, 52].map((frame) => {
    return _render({ frame, input }).match(
      /data-operator-arm[^>]*><path[^>]*>/,
    );
  });
  assert.ok(resting && reaching);
  assert.notEqual(resting[0], reaching[0]);
}

function _getVisibleTexts({
  input,
  frame,
}: Readonly<{ input: Input; frame: number }>): string[] {
  return [
    ...Object.values(input.boundary),
    ...Object.values(input.decision),
    ...input.operatingEmissions.map(prop("label")),
    ...Object.entries(input.copy).flatMap(([key, text]) => {
      return (key === "net" && (!input.showNetAccounting || frame < 110)) ||
        (key === "accountingUnit" && frame < 98)
        ? []
        : [text];
    }),
  ];
}
const EXCLUDED_TEXT_FIELDS: string[] = ["id", "view"];
registerStockPresetAssertions({
  inputSchema,
  defaultInput: DEFAULT_INPUT,
  fixtures,
  invalidInputs,
  contract: carbonStorageAccountingContract,
  render: _render,
  excludedTextFields: EXCLUDED_TEXT_FIELDS,
  getVisibleTexts: _getVisibleTexts,
});
registerStockTextLayoutAssertions({
  inputSchema,
  fixtures,
  render: _render,
  excludedTextFields: EXCLUDED_TEXT_FIELDS,
  getVisibleTexts: _getVisibleTexts,
});
test("minimum empty identifiers and maximum accepted collections stay schema-valid", () => {
  assert.deepEqual(inputSchema.parse(MINIMUM_INPUT), MINIMUM_INPUT);
  assert.deepEqual(inputSchema.parse(DENSE_INPUT), DENSE_INPUT);
});
test("zero operating emissions have no physical ribbon width and the operator contacts the valve", () => {
  const markup = _render({ frame: 150, input: MINIMUM_INPUT });
  const ribbon = markup.match(/data-operation-ribbon[^>]*><path[^>]*>/);
  assert.ok(ribbon);
  assert.equal(
    SvgAttributes.getNumberFromMarkup({
      attributes: ribbon[0],
      name: "stroke-width",
    }),
    0,
  );
  const cue = _render({ frame: 54 });
  const hand = cue.match(/<circle\b[^>]*\bdata-operator-hand[^>]*>/);
  const valve = cue.match(/data-transfer-valve[^>]*><circle[^>]*>/);
  assert.ok(hand && valve);
  assert.equal(
    SvgAttributes.getNumberFromMarkup({ attributes: hand[0], name: "cx" }),
    SvgAttributes.getNumberFromMarkup({ attributes: valve[0], name: "cx" }),
  );
  assert.equal(
    SvgAttributes.getNumberFromMarkup({ attributes: hand[0], name: "cy" }),
    SvgAttributes.getNumberFromMarkup({ attributes: valve[0], name: "cy" }),
  );
});
test("full finite signed equation values stay readable above the bracket and beside their operators", () => {
  fixtures
    .filter(({ input }) => {
      return input.showNetAccounting;
    })
    .forEach(({ id, input }) => {
      const markup = _render({ frame: 150, input: input });
      const { retained, emissions, net } = AMOUNTS[id];
      [retained, emissions, net].forEach((value, index) => {
        _assertBudgetValueCell({ markup, value, index });
      });
    });
});
test("physical separation starts after the operator cue and accounting follows the split", () => {
  const setup = _render({ frame: 24 });
  assert.match(setup, /<g data-retained-ribbon[^>]*><\/g>/);
  assert.match(setup, /<g data-released-ribbon[^>]*><\/g>/);
  assert.doesNotMatch(setup, /data-net=/);
  assert.match(_render({ frame: 120 }), /data-net="9"/);
});
