import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { VideoThemeProvider } from "../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { parseStockInput } from "../contracts/parseStockInput/parseStockInput";
import { getTextFitReportFromContent } from "../contracts/stockTextLayout/getTextFitReportFromContent";
import { ChoroplethClassBreaks } from "../presets/ChoroplethClassBreaks/ChoroplethClassBreaks";
import { choroplethClassBreaksContract as contract } from "../presets/ChoroplethClassBreaks/ChoroplethClassBreaks.contract";
import {
  DEFAULT_INPUT,
  invalidInputs,
} from "../presets/ChoroplethClassBreaks/ChoroplethClassBreaks.fixtures";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import type { Input } from "../presets/ChoroplethClassBreaks/ChoroplethClassBreaks.schema";

function _slots(input: unknown = DEFAULT_INPUT, source = getChartSource()) {
  const capability = stockContracts["choropleth-class-breaks"].textLayout;
  assert.ok(
    capability,
    "choropleth declares every painted string without React",
  );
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
    ...input.zones.flatMap((_, index) => {
      return [`zones.${index}.label`, `zones.${index}.value`];
    }),
    ...input.schemes.flatMap((_, index) => {
      return [
        `schemes.${index}.label`,
        `schemes.${index}.unit`,
        `schemes.${index}.lower`,
        `schemes.${index}.upper`,
        `schemes.${index}.missing`,
      ];
    }),
  ];
}
function _render(input: Input, source = getChartSource(), frame = 150) {
  return renderToStaticMarkup(
    createElement(VideoThemeProvider, {
      source,
      element: "none",
      children: createElement(ChoroplethClassBreaks, {
        input,
        frame,
        accent: "#3caeff",
        id: "choropleth",
      }),
    }),
  );
}
test("choropleth complete fixture inventories agree with preflight and checked SVG", () => {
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
test("choropleth checked structural capability preserves exact semantic failures", () => {
  const capability = stockContracts["choropleth-class-breaks"].textLayout;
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
test("choropleth role transforms retain original normalized source and checked positions", () => {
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
test("choropleth rough neighboring geometry fails with stable slot identity", () => {
  const theme = makeResolvedVideoThemeFromSource(getChartSource());
  const capability = stockContracts["choropleth-class-breaks"].textLayout;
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

test("choropleth-class-breaks omitted input expands independently of checked structural validation", () => {
  const first = parseStockInput({ preset: "choropleth-class-breaks" });
  first.copy.context = "Changed";
  assert.deepEqual(
    parseStockInput({ preset: "choropleth-class-breaks" }),
    DEFAULT_INPUT,
  );
});

test("choropleth real curated widths straddle the same authored fixed-size wrapping boundary", () => {
  const input = {
    ...DEFAULT_INPUT,
    copy: { ...DEFAULT_INPUT.copy, after: "W".repeat(40) },
  };
  const source = (font: string) => {
    return _patch(font, { data: { letterSpacing: 1.1 } });
  };
  const compact = getTextFitReportFromContent({
    item: contract.id,
    revision: 0,
    slots: _slots(input, source("jetbrainsMono")),
  });
  assert.equal(compact.ok, true, JSON.stringify(compact.issues));
  assert.deepEqual(
    parseStockInput({
      preset: "choropleth-class-breaks",
      rawInput: input,
      theme: makeResolvedVideoThemeFromSource(source("jetbrainsMono")),
    }),
    input,
  );
  assert.throws(() => {
    return parseStockInput({
      preset: "choropleth-class-breaks",
      rawInput: input,
      theme: makeResolvedVideoThemeFromSource(source("figtreeStudio")),
    });
  }, /copy\.after/);
  assert.doesNotThrow(() => {
    return _render(input, source("jetbrainsMono"));
  });
  const wide = getTextFitReportFromContent({
    item: contract.id,
    revision: 0,
    slots: _slots(input, source("figtreeStudio")),
  });
  assert.equal(wide.ok, false);
  assert.ok(
    wide.issues.some((issue) => {
      return issue.slotId === "copy.after" && issue.reason === "line-overflow";
    }),
  );
  assert.throws(() => {
    return _render(input, source("figtreeStudio"));
  }, /copy\.after/);
});

test("choropleth intro poses translate the intrinsic bounds and glyph layout together", async () => {
  const { makeVideoMotionFromTokens } =
    await import("../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens");
  const source = getChartSource();
  const motion = makeVideoMotionFromTokens(
    makeResolvedVideoThemeFromSource(source).semantic.motion,
  );
  const slots = _slots(DEFAULT_INPUT, source);
  const report = getTextFitReportFromContent({
    item: contract.id,
    revision: 0,
    slots,
  });
  assert.equal(report.ok, true);
  for (const frame of [10, 30]) {
    const markup = _render(DEFAULT_INPUT, source, frame);
    slots.forEach((slot) => {
      const index = /^zones\.(\d+)\./u.exec(slot.slotId)?.[1];
      const offset =
        index === undefined
          ? 0
          : (1 -
              motion.ramp(
                frame,
                13 + Number(index) * motion.stagger.list,
                motion.scale(25),
              )) *
            motion.entrance.distance;
      assertGeospatialSlotPaint(report.layouts[slot.slotId], markup, {
        x: slot.x,
        y: slot.y + offset,
      });
    });
  }
});

test("choropleth legend text clears the actual rounded panel outline", () => {
  const capability = stockContracts["choropleth-class-breaks"].textLayout;
  assert.ok(capability);
  const report = (font: string, cell = 80) => {
    const theme = makeResolvedVideoThemeFromSource(getChartSource(font));
    const slots = capability.getSlots({
      input: DEFAULT_INPUT,
      canvas: { width: 960, height: 600 },
      theme: {
        ...theme,
        semantic: {
          ...theme.semantic,
          corner: { ...theme.semantic.corner, cell },
        },
      },
    });
    return getTextFitReportFromContent({
      item: contract.id,
      revision: 0,
      slots,
    });
  };
  const generic = report("figtreeStudio");
  assert.equal(generic.ok, false);
  assert.ok(
    generic.issues.some((issue) => {
      return (
        issue.slotId === "schemes.0.label" && issue.field === "availableBounds"
      );
    }),
  );
  assert.equal(report("arial").ok, true);
  assert.equal(report("figtreeStudio", 0).ok, true);
  assert.equal(report("figtreeStudio", 4).ok, true);
  assert.equal(report("figtreeStudio", 300).ok, false);
});
