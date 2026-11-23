import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { VideoThemeProvider } from "../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { parseStockInput } from "../contracts/parseStockInput/parseStockInput";
import { getTextFitReportFromContent } from "../contracts/stockTextLayout/getTextFitReportFromContent";
import { KernelDensitySpread } from "../presets/KernelDensitySpread/KernelDensitySpread";
import { kernelDensitySpreadContract as contract } from "../presets/KernelDensitySpread/KernelDensitySpread.contract";
import {
  DEFAULT_INPUT,
  invalidInputs,
} from "../presets/KernelDensitySpread/KernelDensitySpread.fixtures";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import type { Input } from "../presets/KernelDensitySpread/KernelDensitySpread.schema";

function _slots(input: unknown = DEFAULT_INPUT, source = getChartSource()) {
  const capability = stockContracts["kernel-density-spread"].textLayout;
  assert.ok(capability, "kernel declares every painted string without React");
  return capability.getSlots({
    input,
    theme: makeResolvedVideoThemeFromSource(source),
    canvas: { width: 960, height: 600 },
  });
}
function _ids(_input: Input) {
  return [
    "labels.radius",
    "radii",
    "labels.intensity",
    "labels.unit",
    "labels.points",
    "displayCopy.qualifier",
    "legend.minimum",
    "legend.maximum",
    "points.count",
  ];
}
function _render(input: Input, source = getChartSource(), frame = 150) {
  return renderToStaticMarkup(
    createElement(VideoThemeProvider, {
      source,
      element: "none",
      children: createElement(
        "svg",
        {},
        createElement(KernelDensitySpread, {
          input,
          frame,
          accent: "#3caeff",
          id: "kernel",
        }),
      ),
    }),
  );
}
test("kernel complete fixture inventories agree with preflight and checked SVG", () => {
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
test("kernel checked structural capability preserves exact semantic failures", () => {
  const capability = stockContracts["kernel-density-spread"].textLayout;
  assert.ok(capability);
  for (const input of [
    ...invalidInputs,
    {
      ...DEFAULT_INPUT,
      labels: { ...DEFAULT_INPUT.labels, radius: "x".repeat(29) },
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

function _patch(font: string, graphic: object) {
  return getScopedVideoThemeSource({
    outer: getChartSource(font),
    inner: {
      patches: [
        {
          fontSizes: { kernelBoundary: "32px" },
          other: { video: { semantic: { text: { graphic } } } },
        },
      ],
    },
  });
}
test("kernel legend has a real font boundary against its authored gradient bar", () => {
  const source = (font: string) => {
    return _patch(font, { data: { size: "$fontSizes.kernelBoundary" } });
  };
  const figtree = getTextFitReportFromContent({
    item: contract.id,
    revision: 0,
    slots: _slots(DEFAULT_INPUT, source("figtreeStudio")),
  });
  assert.equal(figtree.ok, true, JSON.stringify(figtree.issues));
  assert.deepEqual(
    parseStockInput({
      preset: "kernel-density-spread",
      rawInput: DEFAULT_INPUT,
      theme: makeResolvedVideoThemeFromSource(source("figtreeStudio")),
    }),
    DEFAULT_INPUT,
  );
  assert.doesNotThrow(() => {
    return _render(DEFAULT_INPUT, source("figtreeStudio"));
  });
  for (const font of ["inter", "jetbrainsMono"]) {
    const report = getTextFitReportFromContent({
      item: contract.id,
      revision: 0,
      slots: _slots(DEFAULT_INPUT, source(font)),
    });
    assert.equal(report.ok, false);
    assert.throws(() => {
      return parseStockInput({
        preset: "kernel-density-spread",
        rawInput: DEFAULT_INPUT,
        theme: makeResolvedVideoThemeFromSource(source(font)),
      });
    }, /legend\.minimum/);
    assert.ok(
      report.issues.some((issue) => {
        return (
          issue.slotId === "legend.minimum" &&
          issue.reason === "height-overflow"
        );
      }),
    );
    assert.throws(() => {
      return _render(DEFAULT_INPUT, source(font));
    }, /legend\.minimum/);
  }
});
test("kernel raw SVG slots retain composite native styles and classic unbudgeted roles", async () => {
  const { getGeospatialHugeSource } = await import("./geospatialSlotFixtures");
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
  const generic = getGeospatialHugeSource("figtreeStudio");
  assert.equal(
    getTextFitReportFromContent({
      item: contract.id,
      revision: 0,
      slots: _slots(DEFAULT_INPUT, generic),
    }).ok,
    false,
  );
  const slots = _slots(
    DEFAULT_INPUT,
    _patch("figtreeStudio", {
      body: { family: "inter" },
      data: { family: "jetbrainsMono", weight: 700, transform: "uppercase" },
    }),
  );
  const minimum = slots.find((slot) => {
    return slot.slotId === "legend.minimum";
  })!;
  assert.equal(minimum.role.fontId, "inter");
  assert.equal(minimum.role.fontWeight, 700);
  assert.equal(minimum.role.textTransform, undefined);
  assert.equal(minimum.role.letterSpacing, undefined);
  assert.equal(minimum.role.fontVariantNumeric, undefined);
});
test("kernel current radius paint retains the report identity and bounded envelope at setup and spread", async () => {
  const { makeVideoMotionFromTokens } =
    await import("../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens");
  const { getKernelSamplesFromInput } =
    await import("../presets/KernelDensitySpread/getKernelSamplesFromInput");
  const { getStockTextLayoutFromSlot } =
    await import("../contracts/stockTextLayout/getStockTextLayoutFromSlot");
  const source = getChartSource();
  const theme = makeResolvedVideoThemeFromSource(source);
  const slot = _slots(DEFAULT_INPUT, source).find((entry) => {
    return entry.slotId === "radii";
  })!;
  for (const frame of [0, 120, 150]) {
    const { radius } = getKernelSamplesFromInput({
      input: DEFAULT_INPUT,
      frame,
      motion: makeVideoMotionFromTokens(theme.semantic.motion),
    });
    const measured = getStockTextLayoutFromSlot({
      ...slot,
      text: String(Number(radius.toPrecision(3))),
    });
    assert.ok(measured.ok && measured.value.profile === "generic");
    assertGeospatialSlotPaint(
      measured.value,
      _render(DEFAULT_INPUT, source, frame),
    );
  }
});

test("kernel-density-spread omitted input expands independently of checked structural validation", () => {
  const first = parseStockInput({ preset: "kernel-density-spread" });
  first.labels.radius = "Changed";
  assert.deepEqual(
    parseStockInput({ preset: "kernel-density-spread" }),
    DEFAULT_INPUT,
  );
});
