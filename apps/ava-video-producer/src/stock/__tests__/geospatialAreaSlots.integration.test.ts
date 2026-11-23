import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { VideoThemeProvider } from "../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { parseStockInput } from "../contracts/parseStockInput/parseStockInput";
import { getTextFitReportFromContent } from "../contracts/stockTextLayout/getTextFitReportFromContent";
import { ProportionalSymbolArea } from "../presets/ProportionalSymbolArea/ProportionalSymbolArea";
import { proportionalSymbolAreaContract as contract } from "../presets/ProportionalSymbolArea/ProportionalSymbolArea.contract";
import {
  DEFAULT_INPUT,
  invalidInputs,
} from "../presets/ProportionalSymbolArea/ProportionalSymbolArea.fixtures";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import type { Input } from "../presets/ProportionalSymbolArea/ProportionalSymbolArea.schema";

function _slots(input: unknown = DEFAULT_INPUT, source = getChartSource()) {
  const capability = stockContracts["proportional-symbol-area"].textLayout;
  assert.ok(capability, "area declares every painted string without React");
  return capability.getSlots({
    input,
    theme: makeResolvedVideoThemeFromSource(source),
    canvas: { width: 960, height: 600 },
  });
}
function _ids(input: Input) {
  return [
    "copy.context",
    "copy.before",
    "copy.after",
    ...input.sites.flatMap((_, index) => {
      return [
        `sites.${index}.label`,
        `sites.${index}.value`,
        `sites.${index}.number`,
      ];
    }),
    "legend.unit",
    ...(input.showRadiusComparison ? ["legend.ratio"] : []),
  ];
}
function _render(input: Input, source = getChartSource(), frame = 150) {
  return renderToStaticMarkup(
    createElement(VideoThemeProvider, {
      source,
      element: "none",
      children: createElement(ProportionalSymbolArea, {
        input,
        frame,
        accent: "#3caeff",
        id: "area",
      }),
    }),
  );
}
test("area complete fixture inventories agree with preflight and checked SVG", () => {
  for (const font of ["arial", "figtreeStudio", "inter", "jetbrainsMono"]) {
    for (const fixture of contract.fixtures) {
      const source = getChartSource(font);
      const slots = _slots(fixture.input, source);
      assert.deepEqual(
        slots.map((slot) => {
          return slot.slotId;
        }),
        _ids(fixture.input),
      );
      const report = getTextFitReportFromContent({
        item: contract.id,
        revision: 0,
        slots,
      });
      if (
        fixture.id === "minimum" &&
        (font === "inter" || font === "jetbrainsMono")
      ) {
        assert.equal(report.ok, false);
        assert.deepEqual(
          report.issues.map((issue) => {
            return [issue.slotId, issue.reason];
          }),
          [["sites.0.number", "height-overflow"]],
        );
        assert.throws(() => {
          return _render(fixture.input, source);
        }, /sites\.0\.number/);
        continue;
      }
      assert.equal(
        report.ok,
        true,
        `${font}/${fixture.id}:${JSON.stringify(report.issues)}`,
      );
      const markup = _render(fixture.input, source);
      assert.equal((markup.match(/<text\b/g) ?? []).length, slots.length);
      if (font === "arial") {
        assert.doesNotMatch(markup, /data-text-slot=/);
      } else {
        Object.values(report.layouts).forEach((layout) => {
          assertGeospatialSlotPaint(layout, markup);
        });
      }
    }
  }
});
test("area checked structural capability preserves exact semantic failures", () => {
  const capability = stockContracts["proportional-symbol-area"].textLayout;
  assert.ok(capability);
  for (const input of [
    ...invalidInputs,
    {
      ...DEFAULT_INPUT,
      copy: { ...DEFAULT_INPUT.copy, context: "x".repeat(41) },
    },
  ]) {
    assert.throws(() => {
      return _slots(input);
    });
    const classic = contract.inputSchema.safeParse(input);
    const structural = capability.structuralSchema.safeParse(input);
    assert.ok(!classic.success && !structural.success);
    assert.deepEqual(classic.error.issues, structural.error.issues);
  }
});

function _patch(font: string, graphic: object, extras: object = {}) {
  return getScopedVideoThemeSource({
    outer: getChartSource(font),
    inner: {
      patches: [
        { other: { video: { ...extras, semantic: { text: { graphic } } } } },
      ],
    },
  });
}
test("area role transforms retain original normalized source and checked positions", () => {
  const input = {
    ...DEFAULT_INPUT,
    copy: { ...DEFAULT_INPUT.copy, before: "lower\tCafe\u0301\r\nnext" },
  };
  const source = _patch("figtreeStudio", { data: { transform: "uppercase" } });
  const report = getTextFitReportFromContent({
    item: contract.id,
    revision: 0,
    slots: _slots(input, source),
  });
  assert.equal(report.ok, true, JSON.stringify(report.issues));
  const layout = report.layouts["copy.before"];
  assert.ok(layout.profile === "generic");
  assert.equal(layout.slot.text, input.copy.before);
  assert.equal(
    layout.layout.lines
      .map((line) => {
        return line.run.text;
      })
      .join(" "),
    "LOWER CAFÉ NEXT",
  );
  assertGeospatialSlotPaint(layout, _render(input, source));
});
test("area rough neighboring geometry fails with stable slot identity", () => {
  const theme = makeResolvedVideoThemeFromSource(getChartSource());
  const capability = stockContracts["proportional-symbol-area"].textLayout;
  assert.ok(capability);
  const slots = capability.getSlots({
    input: DEFAULT_INPUT,
    canvas: { width: 960, height: 600 },
    theme: {
      ...theme,
      semantic: {
        ...theme.semantic,
        sketch: {
          ...theme.semantic.sketch,
          box: { ...theme.semantic.sketch.box, roughness: 1 },
        },
      },
    },
  });
  const report = getTextFitReportFromContent({
    item: contract.id,
    revision: 0,
    slots,
  });
  assert.equal(report.ok, false);
  assert.ok(
    report.issues.some((issue) => {
      return (
        issue.slotId === "copy.before" &&
        issue.reason === "unsupported-geometry" &&
        issue.field === "sketch.shape"
      );
    }),
  );
});

test("area native numbers retain body family with data size and weight and unbounded classic admission", async () => {
  const { getGeospatialHugeSource } = await import("./geospatialSlotFixtures");
  const { getStockTextLayoutFromSlot } =
    await import("../contracts/stockTextLayout/getStockTextLayoutFromSlot");
  const classic = getGeospatialHugeSource("arial");
  assert.equal(
    getTextFitReportFromContent({
      item: contract.id,
      revision: 0,
      slots: _slots(DEFAULT_INPUT, classic),
    }).ok,
    true,
  );
  assert.doesNotThrow(() => {
    return _render(DEFAULT_INPUT, classic);
  });
  const source = _patch("figtreeStudio", {
    body: { family: "inter" },
    data: { family: "jetbrainsMono", weight: 700 },
  });
  const slots = _slots(DEFAULT_INPUT, source);
  const number = slots.find((slot) => {
    return slot.slotId === "sites.0.number";
  })!;
  assert.equal(number.role.fontId, "inter");
  assert.equal(number.role.fontWeight, 700);
  assert.equal(
    getStockTextLayoutFromSlot({
      ...number,
      fontSize: 500,
      role: { ...number.role, fontSize: 500 },
    }).ok,
    false,
  );
});

test("proportional-symbol-area omitted input expands independently of checked structural validation", () => {
  const first = parseStockInput({ preset: "proportional-symbol-area" });
  first.copy.context = "Changed";
  assert.deepEqual(
    parseStockInput({ preset: "proportional-symbol-area" }),
    DEFAULT_INPUT,
  );
});
