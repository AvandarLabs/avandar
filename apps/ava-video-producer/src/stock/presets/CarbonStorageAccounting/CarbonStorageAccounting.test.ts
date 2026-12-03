import assert from "node:assert/strict";
import test from "node:test";
import { prop, propEq } from "@avandar/utils";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { registerStockPresetAssertions } from "../../../../tests/helpers/registerStockPresetAssertions";
import { registerStockTextLayoutAssertions } from "../../../../tests/helpers/registerStockTextLayoutAssertions/registerStockTextLayoutAssertions";
import { SvgAttributes } from "../../../../tests/helpers/SvgAttributes";
import { SvgPaintAssertions } from "../../../../tests/helpers/SvgPaintAssertions/SvgPaintAssertions";
import { makeResolvedVideoThemeFromSource } from "../../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import {
  CLASSIC_VIDEO_THEME_SNAPSHOT,
  VideoThemeSnapshots,
} from "../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { CarbonPhysicalLabels } from "./CarbonPhysicalLabels";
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
import { getCarbonStorageTextSlots } from "./getCarbonStorageTextSlots/getCarbonStorageTextSlots";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";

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
  fixtures.forEach(({ input }) => {
    const retained =
      input.capture.capturedTonnesCO2 - input.capture.releasedTonnesCO2;
    const operations = input.operatingEmissions.reduce((sum, row) => {
      return sum + row.tonnesCO2e;
    }, 0);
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
        retained - operations,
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
  const cell = [...markup.matchAll(/<text ([^>]*)>(.*?)<\/text>/g)].find(
    (match) => {
      return (
        SvgAttributes.getNumberFromMarkup({
          attributes: match[1],
          name: "x",
        }) ===
          540 + index * 135 &&
        SvgAttributes.getNumberFromMarkup({
          attributes: match[1],
          name: "y",
        }) === 510
      );
    },
  );
  assert.ok(cell);
  const spans = [
    ...cell[2].matchAll(/<tspan[^>]*dy="([^"]*)"[^>]*>([^<]*)<\/tspan>/g),
  ];
  assert.equal(
    spans
      .map((span) => {
        return span[2];
      })
      .join(""),
    String(value),
  );
  assert.ok(
    510 +
      spans.reduce((sum, span) => {
        return sum + Number(span[1]);
      }, 0) +
      3.6 <
      550,
  );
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
  assert.notEqual(
    _render({ frame: 24, input: input }).match(
      /<path\b[^>]*\bdata-operator-arm[^>]*>/,
    )?.[0],
    _render({ frame: 52, input: input }).match(
      /<path\b[^>]*\bdata-operator-arm[^>]*>/,
    )?.[0],
  );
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
      return key === "net" && (!input.showNetAccounting || frame < 108)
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
  const ribbon = markup.match(/<path\b[^>]*\bdata-operation-ribbon[^>]*>/);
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
  const valve = cue.match(/<circle\b[^>]*\bdata-transfer-valve[^>]*>/);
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
    .forEach(({ input }) => {
      const markup = _render({ frame: 150, input: input });
      const retained =
        input.capture.capturedTonnesCO2 - input.capture.releasedTonnesCO2;
      const emissions = input.operatingEmissions.reduce((sum, row) => {
        return sum + row.tonnesCO2e;
      }, 0);
      [retained, emissions, retained - emissions].forEach((value, index) => {
        _assertBudgetValueCell({ markup, value, index });
      });
    });
});
test("physical separation starts after the operator cue and accounting follows the split", () => {
  const setup = _render({ frame: 24 });
  const retained = setup.match(/<path\b[^>]*\bdata-retained-ribbon[^>]*>/);
  const released = setup.match(/<path\b[^>]*\bdata-released-ribbon[^>]*>/);
  assert.ok(retained && released);
  assert.match(retained[0], /d="M260 360 V360 H260"/);
  assert.match(released[0], /d="M260 360 H260 V360"/);
  assert.doesNotMatch(setup, /data-net=/);
  assert.match(_render({ frame: 120 }), /data-net="9"/);
});

function _assertCapturedQuantityClearance(
  input: Input,
  classicTheme: ResolvedVideoTheme,
): void {
  const slots = getCarbonStorageTextSlots({ input, theme: classicTheme });
  const paint = SvgPaintAssertions.getVisiblePaintEnvelopesFromMarkup(
    renderToStaticMarkup(
      createElement(
        StockTextSlotsContext.Provider,
        { value: slots },
        createElement(CarbonPhysicalLabels, { input }),
      ),
    ),
  );
  const captured = paint.filter((item) => {
    return (
      item.kind === "text" &&
      item.top >= 374 &&
      item.bottom < 432 &&
      item.left < 248
    );
  });
  assert.ok(captured.length >= 2);
  captured.forEach((line) => {
    return assert.ok(
      Math.abs(line.right - 236) < 1e-6,
      "Captured numerical copy stays beside the tower and clears the pipe at248",
    );
  });
  assert.equal(
    paint.filter(propEq("kind", "rect")).length,
    0,
    "No broad backing erases the physical transfer",
  );
  SvgPaintAssertions.assertPaintClearance({
    texts: paint.filter(propEq("kind", "text")),
    rectangles: [],
  });
}

test("the precise captured quantity and unit sit beside the continuous physical pipe", () => {
  const classicTheme = makeResolvedVideoThemeFromSource(
    VideoThemeSnapshots.toSource({
      snapshot: CLASSIC_VIDEO_THEME_SNAPSHOT,
      overrideIds: [],
    }),
  );
  const denseFixture = carbonStorageAccountingContract.fixtures.find(
    propEq("id", "dense"),
  );
  assert.ok(denseFixture);
  [carbonStorageAccountingContract.defaultInput, denseFixture.input].forEach(
    (input) => {
      _assertCapturedQuantityClearance(input, classicTheme);
    },
  );
});
