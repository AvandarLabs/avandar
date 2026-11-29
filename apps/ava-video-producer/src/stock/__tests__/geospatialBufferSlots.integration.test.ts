import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { VideoThemeProvider } from "../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { getTextFitReportFromContent } from "../contracts/stockTextLayout/getTextFitReportFromContent";
import { DistanceBufferEnvelope } from "../presets/DistanceBufferEnvelope/DistanceBufferEnvelope";
import { distanceBufferEnvelopeContract as contract } from "../presets/DistanceBufferEnvelope/DistanceBufferEnvelope.contract";
import {
  DEFAULT_INPUT,
  invalidInputs,
} from "../presets/DistanceBufferEnvelope/DistanceBufferEnvelope.fixtures";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import type { Input } from "../presets/DistanceBufferEnvelope/DistanceBufferEnvelope.schema";

function _slots(input: unknown = DEFAULT_INPUT, source = getChartSource()) {
  const capability = stockContracts["distance-buffer-envelope"].textLayout;
  assert.ok(capability, "buffer declares every painted string without React");
  return capability.getSlots({
    input,
    theme: makeResolvedVideoThemeFromSource(source),
    canvas: { width: 960, height: 600 },
  });
}
function _render(input: Input, source = getChartSource(), frame = 179) {
  return renderToStaticMarkup(
    createElement(VideoThemeProvider, {
      source,
      element: "none",
      children: createElement(DistanceBufferEnvelope, {
        input,
        frame,
        accent: "#3caeff",
        id: "buffer",
      }),
    }),
  );
}
function _ids(input: Input) {
  return [
    "copy.context",
    "labels.qualifier",
    "origin.label",
    "copy.source",
    "copy.result",
    "radiusUnits",
    "labels.unit",
    "labels.inside",
    "labels.outside",
    "locations.ratio",
    ...input.locations.flatMap((location, index) => {
      const prefix = `locations.${index}`;
      const included =
        Math.hypot(location.x - input.origin.x, location.y - input.origin.y) <=
        input.radiusUnits;
      return [
        `${prefix}.number`,
        `${prefix}.label`,
        ...(input.showDistances ? [`${prefix}.distance`] : []),
        ...(included ? [`${prefix}.result`, `${prefix}.key`] : []),
      ];
    }),
  ];
}
test("buffer pure inventories include fixed, optional and landed text", () => {
  contract.fixtures.forEach((fixture) => {
    assert.deepEqual(
      _slots(fixture.input).map(prop("slotId")),
      _ids(fixture.input),
    );
  });
});
test("buffer actual paint agrees with pure generic layouts and classic counts", () => {
  ["arial", "figtreeStudio", "inter", "jetbrainsMono"].forEach((font) => {
    const source = getChartSource(font);
    contract.fixtures.forEach((fixture) => {
      const slots = _slots(fixture.input, source);
      const report = getTextFitReportFromContent({
        item: contract.id,
        revision: 0,
        slots,
      });
      assert.equal(report.ok, true, `${font}:${JSON.stringify(report.issues)}`);
      const markup = _render(fixture.input, source);
      assert.equal((markup.match(/<text\b/g) ?? []).length, slots.length);
      if (font !== "arial") {
        Object.values(report.layouts).forEach((layout) => {
          return assertGeospatialSlotPaint(layout, markup);
        });
      }
    });
  });
});
test("buffer checked structural input retains original rejection details", () => {
  const capability = stockContracts["distance-buffer-envelope"].textLayout;
  assert.ok(capability);
  [
    ...invalidInputs,
    {
      ...DEFAULT_INPUT,
      copy: { ...DEFAULT_INPUT.copy, context: "x".repeat(37) },
    },
  ].forEach((input) => {
    assert.throws(() => {
      return _slots(input);
    });
    const classic = contract.inputSchema.safeParse(input);
    const structural = capability.structuralSchema.safeParse(input);
    assert.ok(!classic.success && !structural.success);
    assert.deepEqual(classic.error.issues, structural.error.issues);
  });
});

test("buffer unbudgeted classic raw roles stay admitted while generic enforces actual circle ink", async () => {
  const { getGeospatialHugeSource } = await import("./geospatialSlotFixtures");
  ["arial", "figtreeStudio"].forEach((font) => {
    const source = getGeospatialHugeSource(font);
    const report = getTextFitReportFromContent({
      item: contract.id,
      revision: 0,
      slots: _slots(DEFAULT_INPUT, source),
    });
    assert.equal(report.ok, font === "arial");
    if (font === "arial") {
      assert.doesNotThrow(() => {
        return _render(DEFAULT_INPUT, source);
      });
    } else {
      assert.throws(() => {
        return _render(DEFAULT_INPUT, source);
      }, /locations\.(ratio|0\.number)/);
    }
  });
});
test("buffer hidden result inventory preserves actual early paint conditions", () => {
  const source = getChartSource("figtreeStudio");
  const markup = _render(DEFAULT_INPUT, source, 0);
  assert.doesNotMatch(markup, /data-text-slot="locations\.0\.(key|result)"/);
  assert.match(markup, /data-text-slot="locations\.0\.distance"/);
  const changed = { ...DEFAULT_INPUT, showDistances: false };
  assert.ok(
    !_slots(changed, source).some((slot) => {
      return slot.slotId.endsWith(".distance");
    }),
  );
  assert.doesNotMatch(_render(changed, source), /data-distance-label/);
});

test("buffer scoped transformations preserve complete normalized source and composite native roles", async () => {
  const { getScopedVideoThemeSource } =
    await import("../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource");
  const input = {
    ...DEFAULT_INPUT,
    locations: DEFAULT_INPUT.locations.map((location, index) => {
      return index
        ? location
        : { ...location, label: "lower\tCafe\u0301\r\nnext" };
    }),
  };
  const source = getScopedVideoThemeSource({
    outer: getChartSource(),
    inner: {
      patches: [
        {
          other: {
            video: {
              semantic: {
                text: {
                  graphic: {
                    body: { family: "inter" },
                    data: {
                      family: "jetbrainsMono",
                      weight: 700,
                      transform: "uppercase",
                    },
                  },
                },
              },
            },
          },
        },
      ],
    },
  });
  const report = getTextFitReportFromContent({
    item: contract.id,
    revision: 0,
    slots: _slots(input, source),
  });
  assert.equal(report.ok, true, JSON.stringify(report.issues));
  const label = report.layouts["locations.0.label"];
  assert.ok(label.profile === "generic");
  assert.equal(label.slot.text, input.locations[0].label);
  assert.equal(
    label.layout.lines
      .map((line) => {
        return line.run.text;
      })
      .join(" "),
    "LOWER CAFÉ NEXT",
  );
  assertGeospatialSlotPaint(label, _render(input, source));
  const ratio = report.layouts["locations.ratio"].slot;
  assert.equal(ratio.role.fontId, "inter");
  assert.equal(ratio.role.fontWeight, 700);
  assert.equal(ratio.role.textTransform, undefined);
});
test("buffer rough local map enclosures fail canonically without changing classic admission", () => {
  const theme = makeResolvedVideoThemeFromSource(getChartSource());
  const capability = stockContracts["distance-buffer-envelope"].textLayout;
  assert.ok(capability);
  const slots = capability.getSlots({
    input: DEFAULT_INPUT,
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
    canvas: { width: 960, height: 600 },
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
        issue.slotId === "radiusUnits" &&
        issue.reason === "unsupported-geometry"
      );
    }),
  );
});

test("buffer raw values use actual empty-neighbor clearance rather than nominal label widths", async () => {
  const { getScopedVideoThemeSource } =
    await import("../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource");
  const input = {
    ...DEFAULT_INPUT,
    radiusUnits: 1e-12,
    showDistances: false,
    locations: DEFAULT_INPUT.locations.slice(0, 2).map((location) => {
      return { ...location, label: "" };
    }),
  };
  const source = getScopedVideoThemeSource({
    outer: getChartSource(),
    inner: {
      patches: [
        {
          fontSizes: { bufferRaw: "60px" },
          other: {
            video: {
              semantic: {
                text: { graphic: { data: { size: "$fontSizes.bufferRaw" } } },
              },
            },
          },
        },
      ],
    },
  });
  const report = getTextFitReportFromContent({
    item: contract.id,
    revision: 0,
    slots: _slots(input, source),
  });
  assert.equal(report.ok, true, JSON.stringify(report.issues));
  assert.doesNotThrow(() => {
    return _render(input, source);
  });
});

test("geospatial omitted input expands independently through combined classic validation", async () => {
  const { parseStockInput } =
    await import("../contracts/parseStockInput/parseStockInput");
  (
    [
      "distance-buffer-envelope",
      "geometry-detail-budget",
      "spatial-grid-binning",
    ] as const
  ).forEach((preset) => {
    const first = parseStockInput({ preset });
    first.copy.context = "Changed";
    assert.deepEqual(
      parseStockInput({ preset }),
      stockContracts[preset].defaultInput,
    );
  });
});

test("geospatial public classic parsers retain historically unbudgeted raw role edits", async () => {
  const { parseStockInput } =
    await import("../contracts/parseStockInput/parseStockInput");
  const { getGeospatialHugeSource } = await import("./geospatialSlotFixtures");
  const theme = makeResolvedVideoThemeFromSource(
    getGeospatialHugeSource("arial"),
  );
  (
    [
      "distance-buffer-envelope",
      "geometry-detail-budget",
      "spatial-grid-binning",
    ] as const
  ).forEach((preset) => {
    assert.deepEqual(
      parseStockInput({
        preset,
        rawInput: stockContracts[preset].defaultInput,
        theme,
      }),
      stockContracts[preset].defaultInput,
    );
  });
});

test("buffer local map clearance includes the actual scaled compass outline", async () => {
  const { getScopedVideoThemeSource } =
    await import("../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource");
  const input = {
    ...DEFAULT_INPUT,
    origin: { ...DEFAULT_INPUT.origin, x: 20, y: 20 },
    radiusUnits: 20,
  };
  const source = getScopedVideoThemeSource({
    outer: getChartSource(),
    inner: {
      patches: [
        {
          other: { video: { semantic: { stroke: { default: 20, scale: 4 } } } },
        },
      ],
    },
  });
  const report = getTextFitReportFromContent({
    item: contract.id,
    revision: 0,
    slots: _slots(input, source),
  });
  assert.equal(report.ok, false);
  assert.ok(
    report.issues.some((issue) => {
      return (
        issue.slotId === "radiusUnits" && issue.reason === "height-overflow"
      );
    }),
  );
  assert.throws(() => {
    return _render(input, source);
  }, /radiusUnits/);
});

test("buffer generic paint preserves the explicit ratio accent and landed key ground fill", () => {
  const source = getChartSource("figtreeStudio");
  const theme = makeResolvedVideoThemeFromSource(source);
  const markup = _render(DEFAULT_INPUT, source);
  const ratio = markup.match(
    /<text\b[^>]*data-text-slot="locations\.ratio"[^>]*>/,
  )?.[0];
  const key = markup.match(
    /<text\b[^>]*data-text-slot="locations\.0\.key"[^>]*>/,
  )?.[0];
  assert.ok(ratio);
  assert.ok(key);
  assert.notEqual(theme.semantic.text.graphic.data.color, "#3caeff");
  assert.notEqual(
    theme.semantic.text.graphic.data.color,
    theme.semantic.color.ground,
  );
  assert.match(ratio, /fill="#3caeff"/);
  assert.ok(key.includes(`fill="${theme.semantic.color.ground}"`), key);
});
