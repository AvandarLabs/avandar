import { getStockRequestTextFitReport } from "../../../../../showcase/textFit/getStockRequestTextFitReport";
import { BUILT_IN_VIDEO_THEMES } from "../../../../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeSnapshots } from "../../../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { stockContracts } from "../../../../registry/stockContracts";
import {
  createGraphicTextPatch,
  drawStock,
} from "../../../../textFit/__tests__/ownBoxStockTextFitTestHelpers";
import { getRenderedTextFitReport } from "../../../../textFit/getRenderedTextFitReport/getRenderedTextFitReport";
import { PopulationNormalizedMapTestState } from "./PopulationNormalizedMapTestState";
import type { VideoThemePatch } from "../../../../../videoTheme/videoTheme.types";
import type { StockRequest } from "../../../../contracts/StockContract.types";

const {
  render: _render,
  getVisibleTexts: _getVisibleTexts,
  EXCLUDED_TEXT_FIELDS,
} = PopulationNormalizedMapTestState;
import assert from "node:assert/strict";
import test from "node:test";
import { registerStockPresetAssertions } from "../../../../../../tests/helpers/registerStockPresetAssertions";
import { registerStockTextLayoutAssertions } from "../../../../../../tests/helpers/registerStockTextLayoutAssertions/registerStockTextLayoutAssertions";
import { SvgAttributes } from "../../../../../../tests/helpers/SvgAttributes";
import { populationNormalizedMapContract } from "../../PopulationNormalizedMap.contract";
import {
  defaultInput,
  fixtures,
  invalidInputs,
} from "../../PopulationNormalizedMap.fixtures";
import { inputSchema } from "../../PopulationNormalizedMap.schema";
import { makeCountRateEqualityRemainValuesFromAuthoredValues as _makeCountRateEqualityRemainValuesFromAuthoredValues } from "./makeCountRateEqualityRemainValuesFromAuthoredValues";

test("default population hold frame reports counts four and three with rates ten and thirty", () => {
  const markup = _render({ frame: 150 });
  assert.match(markup, /data-records="4" data-population="40" data-rate="10"/);
  assert.match(markup, /data-records="3" data-population="10" data-rate="30"/);
});

registerStockPresetAssertions({
  inputSchema,
  defaultInput,
  fixtures,
  invalidInputs,
  contract: populationNormalizedMapContract,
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

test("lids lift and settle while legends change units and preserve denominators", () => {
  assert.match(
    SvgAttributes.fromMarker({
      markup: _render({ frame: 0 }),
      marker: "lifted-zone",
    }),
    /translate\(0 0\)/,
  );
  assert.match(
    SvgAttributes.fromMarker({
      markup: _render({ frame: 72 }),
      marker: "lifted-zone",
    }),
    /translate\(0 -32\)/,
  );
  assert.match(
    SvgAttributes.fromMarker({
      markup: _render({ frame: 108 }),
      marker: "lifted-zone",
    }),
    /translate\(0 0\)/,
  );
  assert.match(
    _render({ frame: 0 }),
    /data-legend-measure="count" data-legend-maximum="5"/,
  );
  assert.match(
    _render({ frame: 150 }),
    /data-legend-measure="normalized" data-legend-maximum="40"/,
  );
  const hidden = _render({
    frame: 150,
    input: { ...defaultInput, keepFractionsVisible: false },
  });
  assert.match(hidden, /aria-label="40"/);
  assert.match(hidden, /aria-label="10"/);
});

test("count and rate equality remain distinct and domains reject clipping", () => {
  const equalCounts = inputSchema.parse({
    ...defaultInput,
    zones: defaultInput.zones.map((zone) => {
      return { ...zone, records: 4 };
    }),
  });
  assert.match(
    _render({ frame: 150, input: equalCounts }),
    /data-records="4" data-population="10" data-rate="40"/,
  );
  const equalRates = inputSchema.parse({
    ...defaultInput,
    zones: [defaultInput.zones[0], { ...defaultInput.zones[1], records: 1 }],
  });
  assert.match(
    _render({ frame: 150, input: equalRates }),
    /data-records="1" data-population="10" data-rate="10"/,
  );
  assert.equal(
    inputSchema.safeParse({
      ...defaultInput,
      colorDomains: { countMaximum: 4, normalizedMaximum: 30 },
    }).success,
    true,
  );
  _makeCountRateEqualityRemainValuesFromAuthoredValues().forEach((input) => {
    return assert.equal(inputSchema.safeParse(input).success, false);
  });
  assert.match(
    _render({ frame: 150, input: fixtures[1].input }),
    /data-records="0" data-population="1" data-rate="0"/,
  );
});

test("adjacent zones keep all fraction shelves and use each explicit color domain", () => {
  const input = fixtures[2].input;
  const setup = _render({ frame: 0, input: input });
  const hold = _render({ frame: 150, input: input });
  assert.equal((hold.match(/data-fraction-zone=/g) ?? []).length, 4);
  assert.equal((hold.match(/aria-label="1000"/g) ?? []).length, 4);
  assert.match(setup, /fill-opacity="0.88"/);
  assert.ok(
    Math.abs(
      SvgAttributes.getNumberFromMarkup({
        attributes: SvgAttributes.fromMarker({
          markup: hold,
          marker: "zone-shade",
        }),
        name: "fill-opacity",
      }) - 0.196,
    ) < 1e-12,
  );
  [
    ...hold.matchAll(
      /data-denominator-connector="[^"]+" d="M[^"]+ L590 ([\d.]+) L627 ([\d.]+)"/g,
    ),
  ].forEach((match) => {
    return assert.equal(match[1], match[2]);
  });
});

test("exact normalized maximum accepts seven records per twenty-five people at rate twenty-eight", () => {
  const input = {
    ...defaultInput,
    zones: defaultInput.zones.map((zone) => {
      return { ...zone, records: 7, population: 25 };
    }),
    rateBase: 100 as const,
    colorDomains: { countMaximum: 7, normalizedMaximum: 28 },
  };
  const result = inputSchema.safeParse(input);
  assert.equal(result.success, true, "The exact rate 7 * 100 / 25 is 28");
  const markup = _render({ frame: 150, input: input });
  assert.equal(
    (
      markup.match(/data-records="7" data-population="25" data-rate="28"/g) ??
      []
    ).length,
    2,
  );
  assert.equal((markup.match(/aria-label="28"/g) ?? []).length, 2);
  const shades = [...markup.matchAll(/<path\b([^>]*data-zone-shade=[^>]*)>/g)];
  assert.equal(shades.length, 2);
  shades.forEach(([, attributes]) => {
    return assert.equal(
      SvgAttributes.getNumberFromMarkup({ attributes, name: "fill-opacity" }),
      0.88,
    );
  });
});

test("a normalized maximum immediately below twenty-eight rejects clipping without epsilon", () => {
  assert.equal(
    inputSchema.safeParse({
      ...defaultInput,
      zones: defaultInput.zones.map((zone) => {
        return { ...zone, records: 7, population: 25 };
      }),
      rateBase: 100,
      colorDomains: { countMaximum: 7, normalizedMaximum: 27.999999999999996 },
    }).success,
    false,
  );
});

const REVIEW_PRESET = "population-normalized-map";

function _getPaintFitProbe({
  request,
  themeId,
  patch,
}: Readonly<{
  request: StockRequest;
  themeId: string;
  patch: VideoThemePatch;
}>) {
  const theme = VideoThemeSnapshots.fromLibrary({
    library: BUILT_IN_VIDEO_THEMES,
    themeId,
    patches: [patch],
  });
  const overrideIds = [request.preset];
  return {
    report: getStockRequestTextFitReport({ request, theme, overrideIds }),
    source: VideoThemeSnapshots.toSource({ snapshot: theme, overrideIds }),
  };
}

test("paint-measured legend refuses an invalid alternate caption before the switch", () => {
  const input = structuredClone(stockContracts[REVIEW_PRESET].defaultInput);
  Object.assign(input.copy, {
    context: "Map",
    countLegend: "Count",
    normalizedLegend: "W".repeat(34),
    records: "N",
    population: "Pop",
    per: "Per",
  });
  input.periodLabel = "May";
  input.zones.forEach((zone, index) => {
    zone.label = String(index);
  });
  const request = { preset: REVIEW_PRESET, schemaVersion: 1, input } as const;
  const { report, source } = _getPaintFitProbe({
    request,
    themeId: "figtree-studio",
    patch: createGraphicTextPatch({
      data: { letterSpacing: 2.5 },
    }),
  });
  assert.ok(
    report.issues.some((issue) => {
      return (
        issue.slotId === "copy.legend" &&
        issue.reason === "line-overflow" &&
        issue.fieldPath.join(".") === "input.copy.normalizedLegend"
      );
    }),
    JSON.stringify(report.issues),
  );
  assert.throws(() => {
    return drawStock(request, source, 0);
  }, /copy\.legend.*normalizedLegend/u);
});

test("paint-measured legend measures both formatted maxima at the same baseline", () => {
  const input = stockContracts[REVIEW_PRESET].defaultInput;
  const request = { preset: REVIEW_PRESET, schemaVersion: 1, input } as const;
  const { report, source } = _getPaintFitProbe({
    request,
    themeId: "figtree-studio",
    patch: {},
  });
  const atSetup = getRenderedTextFitReport({
    request,
    outerSource: source,
    frames: [0],
  });
  const atHold = getRenderedTextFitReport({
    request,
    outerSource: source,
    frames: [150],
  });
  const count = "0 – " + input.colorDomains.countMaximum;
  const normalized = "0 – " + input.colorDomains.normalizedMaximum;
  assert.equal(report.ok, true);
  [atSetup, atHold].forEach(({ layouts }) => {
    assert.deepEqual(layouts["legend.maximum"]?.slot.envelopeTexts, [
      count,
      normalized,
    ]);
    assert.deepEqual(layouts["copy.legend"]?.slot.envelopeTexts, [
      input.copy.countLegend,
      input.copy.normalizedLegend,
    ]);
  });
  assert.ok(
    drawStock(request, source, 0).includes('aria-label="' + count + '"'),
  );
  assert.ok(
    drawStock(request, source, 150).includes('aria-label="' + normalized + '"'),
  );
});
