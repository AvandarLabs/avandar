import assert from "node:assert/strict";
import test from "node:test";
import { prop, propEq } from "@avandar/utils";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { LEGACY_IDS } from "../../../tests/fixtures/legacyStockIds";
import classicTheme from "../../../themes/classic.theme.json";
import { getStockRequestTextFitReport } from "../../showcase/textFit/getStockRequestTextFitReport";
import { VideoThemeProvider } from "../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import {
  CLASSIC_VIDEO_THEME_SNAPSHOT,
  VideoThemeSnapshots,
} from "../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { parseStockInput } from "../contracts/parseStockInput/parseStockInput";
import { stockContracts } from "../registry/stockContracts";
import { StockGraphic } from "../StockGraphic/StockGraphic";
import { assertChartValuesCollectionLengthsMarkup as _assertChartValuesCollectionLengthsMarkup } from "./assertChartValuesCollectionLengthsMarkup";
import { applyApprovedMoves } from "./legacyContractSupport/legacyApprovedMoves";
import { LegacyRenderHarness } from "./legacyContractSupport/LegacyRenderHarness";
import type { StockRequest } from "../contracts/StockContract.types";

test("original twenty samples preserve every SVG label and geometry at all sixty gates", () => {
  assert.equal(LegacyRenderHarness.BASELINE.records.length, 60);
  LegacyRenderHarness.BASELINE.records.forEach(({ preset, frame, svg }) => {
    // The test passes the mint accent and the ground explicitly so the output
    // matches the recorded markup.
    const actual = renderToStaticMarkup(
      createElement(StockGraphic, {
        preset,
        frame,
        accent: classicTheme.other.video.atomic.swatch.mint,
        background: classicTheme.other.video.atomic.swatch.ground,
      }),
    );
    assert.equal(
      LegacyRenderHarness.normalizeSvgIds(actual),
      LegacyRenderHarness.normalizeSvgIds(applyApprovedMoves(preset, svg)),
      `${preset} frame ${frame}`,
    );
  });
});

test("all legacy entries expose complete controls, bindings and changed fixtures", () => {
  LEGACY_IDS.forEach((preset) => {
    const contract = stockContracts[preset];
    assert.ok(contract.controls.length > 0, `${preset} needs controls`);
    assert.ok(contract.bindingExamples.length > 0, `${preset} needs bindings`);
    assert.ok(
      contract.defaultTextPaths.length > 0,
      `${preset} needs copy paths`,
    );
    assert.deepEqual(
      contract.fixtures.map(prop<{ id: string }, "id", string>("id")),
      ["default", "dense", "changed"],
    );
    [...contract.fixtures, ...contract.bindingExamples].forEach(({ input }) => {
      assert.deepEqual(parseStockInput({ preset, rawInput: input }), input);
      assert.doesNotMatch(
        LegacyRenderHarness.render({ preset, input }),
        /NaN|Infinity|undefined/,
      );
    });
    const changed = contract.fixtures.find(propEq("id", "changed"));
    assert.ok(changed);
    assert.notEqual(
      LegacyRenderHarness.render({ preset, input: changed.input }),
      LegacyRenderHarness.render({ preset, input: contract.defaultInput }),
    );
    assert.throws(() => {
      return parseStockInput({ preset, rawInput: {} });
    });
    assert.throws(() => {
      return parseStockInput({
        preset,
        rawInput: { ...contract.defaultInput, unexpected: true },
      });
    });
  });
});

test("authored graph edges and node labels determine only the supplied network", () => {
  const input = {
    nodes: [
      { x: 200, y: 200, label: "West", detail: "START" },
      { x: 600, y: 300, label: "East", detail: "END" },
    ],
    edges: [[0, 1]],
    showPackets: false,
  };
  const markup = LegacyRenderHarness.render({ preset: "network-graph", input });
  assert.match(markup, />West</);
  assert.match(markup, />East</);
  assert.match(markup, /M200,200 C380,200 420,300 600,300/);
  assert.doesNotMatch(markup, /Nexus|Alpha/);
  assert.equal((markup.match(/pathLength="1"/g) ?? []).length, 1);
  assert.throws(() => {
    return LegacyRenderHarness.render({
      preset: "network-graph",
      input: { ...input, edges: [[0, 2]] },
    });
  });
});

test("traversal follows authored adjacent edges instead of the default route", () => {
  const input = structuredClone(stockContracts["node-traversal"].defaultInput);
  Object.assign(input, { route: [0, 1, 3, 5, 6], showRouteLabel: false });
  const markup = LegacyRenderHarness.render({
    preset: "node-traversal",
    input,
  });
  assert.doesNotMatch(markup, /A → C → D → E → G/);
  assert.match(
    markup,
    /x1="341.9316245627255" y1="191.95299188687378" x2="470.06837543727454" y2="280.0470081131262"/,
  );
  assert.throws(() => {
    return LegacyRenderHarness.render({
      preset: "node-traversal",
      input: { ...input, route: [0, 6] },
    });
  });
});

test("chart values and collection lengths control bar widths and trace coordinates", () => {
  const bars = structuredClone(stockContracts["bar-race"].defaultInput);
  Object.assign(bars, {
    bars: [
      {
        label: "Authored",
        start: 10,
        end: 25,
        from: 0,
        to: 0,
        color: "#82c8f2",
      },
    ],
    heading: "One supplied bar",
    showLegend: false,
  });
  const markup = LegacyRenderHarness.render({
    preset: "bar-race",
    input: bars,
  });
  _assertChartValuesCollectionLengthsMarkup(markup);
  assert.throws(() => {
    return LegacyRenderHarness.render({
      preset: "bar-race",
      input: {
        ...bars,
        bars: [{ ...bars.bars[0], label: "Overflow", start: 101, end: 0 }],
      },
    });
  });
});

test("mapping enrichment retains explicit correspondence and source-derived acceptance", () => {
  const contract = stockContracts["schema-mapping"];
  assert.ok(contract.metadata.tags.some(propEq("message", "case schema")));
  assert.ok(
    contract.semanticRules.some(({ description }) => {
      return description.includes("never manufacture");
    }),
  );
  const input = {
    mappings: [{ source: "identifier", target: "case_key", type: "string" }],
    sourceLabel: "Dataset",
    targetLabel: "Case fields",
    showChecks: false,
  };
  const markup = LegacyRenderHarness.render({
    preset: "schema-mapping",
    input,
  });
  assert.match(markup, />identifier</);
  assert.match(markup, />case_key</);
  assert.doesNotMatch(markup, /record_id|created_at|timestamp/);
});

test("all authored fixture text is passed through instead of retaining default labels", () => {
  const getText = (options: { value: unknown; key?: string }): string[] => {
    const { value, key = "" } = options;
    if (["color", "command", "lines"].includes(key)) {
      return [];
    }
    if (typeof value === "string") {
      return value ? [value] : [];
    }
    if (Array.isArray(value)) {
      return value.flatMap((item) => {
        return getText({ value: item, key });
      });
    }
    return value && typeof value === "object"
      ? Object.entries(value).flatMap(([field, item]) => {
          return getText({ value: item, key: field });
        })
      : [];
  };
  LEGACY_IDS.forEach((preset) => {
    stockContracts[preset].fixtures.forEach(({ id, input }) => {
      const markup = LegacyRenderHarness.render({ preset, input });
      const visibleInput =
        preset === "line-trace" &&
        "showReference" in input &&
        !input.showReference
          ? { ...input, referenceLabel: "" }
          : preset === "dot-matrix" &&
              "showLegend" in input &&
              !input.showLegend
            ? { ...input, groups: [] }
            : input;
      getText({ value: visibleInput }).forEach((text) => {
        const escaped = renderToStaticMarkup(
          createElement("text", null, text),
        ).slice(6, -7);
        assert.ok(markup.includes(escaped), `${preset} ${id} dropped ${text}`);
      });
    });
  });
});

test("masked words reject content wider than the fixed authored masks", () => {
  const input = stockContracts["word-reveal"].defaultInput;
  _assertClassicOverflow({
    request: {
      preset: "word-reveal",
      input: { ...input, words: [{ word: "WWWWWW", accented: false }] },
    },
    fieldPath: ["words", 0, "word"],
  });
});

const CLASSIC_SOURCE = VideoThemeSnapshots.toSource({
  snapshot: CLASSIC_VIDEO_THEME_SNAPSHOT,
  overrideIds: [],
});

function _renderClassicStock(request: StockRequest): string {
  return renderToStaticMarkup(
    createElement(VideoThemeProvider, {
      source: CLASSIC_SOURCE,
      element: "none",
      children: createElement(StockGraphic, { ...request, frame: 150 }),
    }),
  );
}

function _assertClassicOverflow({
  request,
  fieldPath,
}: Readonly<{
  request: StockRequest;
  fieldPath: ReadonlyArray<string | number>;
}>): void {
  const report = getStockRequestTextFitReport({
    request,
    theme: CLASSIC_VIDEO_THEME_SNAPSHOT,
  });
  const field = fieldPath.join(".");
  assert.equal(report.ok, false, field);
  assert.ok(
    report.issues.some((issue) => {
      return (
        issue.field === `input.${field}` && issue.reason === "word-overflow"
      );
    }),
    JSON.stringify(report.issues),
  );
  assert.throws(
    () => {
      return _renderClassicStock(request);
    },
    (error) => {
      return (
        error instanceof Error &&
        error.message.includes(`${field}: word-overflow`)
      );
    },
  );
}

function _assertClassicFits(request: StockRequest): void {
  const report = getStockRequestTextFitReport({
    request,
    theme: CLASSIC_VIDEO_THEME_SNAPSHOT,
  });
  assert.equal(report.ok, true, JSON.stringify(report.issues));
  assert.doesNotThrow(() => {
    return _renderClassicStock(request);
  });
}

test("wide authored labels fail before overflowing fixed node and bar slots", () => {
  const graph = stockContracts["network-graph"].defaultInput;
  _assertClassicOverflow({
    request: {
      preset: "network-graph",
      input: {
        ...graph,
        nodes: [
          { ...graph.nodes[0], label: "W".repeat(12) },
          ...graph.nodes.slice(1),
        ],
      },
    },
    fieldPath: ["nodes", 0, "label"],
  });

  const race = stockContracts["bar-race"].defaultInput;
  const requestWithLabel = (label: string): StockRequest => {
    return {
      preset: "bar-race",
      input: {
        ...race,
        bars: [{ ...race.bars[0], label }, ...race.bars.slice(1)],
      },
    };
  };
  _assertClassicOverflow({
    request: requestWithLabel("W".repeat(12)),
    fieldPath: ["bars", 0, "label"],
  });
  _assertClassicFits(requestWithLabel("WWWW"));
});

test("dense traversal summaries expand within the header instead of overflowing the pill", () => {
  const dense = stockContracts["node-traversal"].fixtures.find(
    propEq("id", "dense"),
  );
  assert.ok(dense);
  const markup = LegacyRenderHarness.render({
    preset: "node-traversal",
    input: dense.input,
  });
  assert.match(markup, /x="676" y="44" width="220"/);
  assert.match(markup, />A → B → C → D → E → F → G</);
});

test("long node labels wrap a complete route summary inside the header", () => {
  const contract = stockContracts["node-traversal"];
  const dense = contract.fixtures.find(propEq("id", "dense"));
  assert.ok(dense);
  const input = {
    ...dense.input,
    nodes: dense.input.nodes.map((node, index) => {
      return { ...node, label: `MMMMMMM${index}` };
    }),
  };
  const markup = LegacyRenderHarness.render({
    preset: "node-traversal",
    input,
  });
  assert.match(markup, /x="520" y="44" width="376"/);
  assert.match(markup, /font-size="12"/);
  input.nodes.forEach(({ label }) => {
    return assert.ok(markup.includes(label));
  });
});

test("baseline normalization preserves semantic SVG definition suffixes", () => {
  assert.equal(
    LegacyRenderHarness.normalizeSvgIds(
      'id="stock-_R_0_-chart-fill" fill="url(#stock-_R_0_-chart-fill)"',
    ),
    'id="stock-ID-chart-fill" fill="url(#stock-ID-chart-fill)"',
  );
  assert.equal(
    LegacyRenderHarness.normalizeSvgIds('id="stock-_R_9_-chart-fill"'),
    LegacyRenderHarness.normalizeSvgIds('id="stock-_R_0_-chart-fill"'),
  );
  assert.notEqual(
    LegacyRenderHarness.normalizeSvgIds('id="stock-_R_0_-chart-clip"'),
    LegacyRenderHarness.normalizeSvgIds('id="stock-_R_0_-scan-clip"'),
  );
});

test("large weighted metric and unit pairs cannot overflow the fixed display", () => {
  const input = stockContracts["metric-counter"].defaultInput;
  _assertClassicOverflow({
    request: {
      preset: "metric-counter",
      input: { ...input, value: 0, unit: " mmmmmm" },
    },
    fieldPath: ["value"],
  });
  _assertClassicFits({
    preset: "metric-counter",
    input: { ...input, value: 725, unit: " kg" },
  });
});
