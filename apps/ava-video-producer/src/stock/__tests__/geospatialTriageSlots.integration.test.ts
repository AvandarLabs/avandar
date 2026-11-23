import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { VideoThemeProvider } from "../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { parseStockInput } from "../contracts/parseStockInput/parseStockInput";
import { getTextFitReportFromContent } from "../contracts/stockTextLayout/getTextFitReportFromContent";
import { CoordinateQualityTriage } from "../presets/CoordinateQualityTriage/CoordinateQualityTriage";
import { coordinateQualityTriageContract as contract } from "../presets/CoordinateQualityTriage/CoordinateQualityTriage.contract";
import {
  DEFAULT_INPUT,
  INVALID_INPUTS,
} from "../presets/CoordinateQualityTriage/CoordinateQualityTriage.fixtures";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import { getGeospatialHugeSource } from "./geospatialSlotFixtures";
import type { Input } from "../presets/CoordinateQualityTriage/CoordinateQualityTriage.schema";

function _slots(input: unknown = DEFAULT_INPUT, source = getChartSource()) {
  const capability = stockContracts["coordinate-quality-triage"].textLayout;
  assert.ok(capability, "triage declares all painted text without a renderer");
  return capability.getSlots({
    input,
    theme: makeResolvedVideoThemeFromSource(source),
    canvas: { width: 960, height: 600 },
  });
}
function _report(input: unknown = DEFAULT_INPUT, source = getChartSource()) {
  return getTextFitReportFromContent({
    item: contract.id,
    revision: 0,
    slots: _slots(input, source),
  });
}
function _render(input: Input, source = getChartSource(), frame = 150) {
  return renderToStaticMarkup(
    createElement(VideoThemeProvider, {
      source,
      element: "none",
      children: createElement(CoordinateQualityTriage, {
        input,
        frame,
        accent: "#3caeff",
        id: "triage",
      }),
    }),
  );
}
function _expected(input: Input): string[] {
  return [
    "copy.context",
    "copy.before",
    "copy.after",
    "labels.plotted",
    "labels.total",
    "total",
    "ticks.west",
    "ticks.east",
    "ticks.north",
    "ticks.south",
    ...["plotted", "missing", "nonNumeric", "range"].flatMap(
      (reason, index) => {
        return [
          `outcomes.${reason}.count`,
          ...(index ? [`labels.${reason}`] : []),
        ];
      },
    ),
    ...input.rows.flatMap((row, index) => {
      return [
        `rows.${index}.key`,
        `rows.${index}.id`,
        ...(typeof row.latitude === "number" &&
        typeof row.longitude === "number" &&
        Math.abs(row.latitude) <= 90 &&
        Math.abs(row.longitude) <= 180
          ? [`rows.${index}.reference`]
          : []),
        ...(input.showValues
          ? [`rows.${index}.latitude`, `rows.${index}.longitude`]
          : []),
        `rows.${index}.token`,
      ];
    }),
  ];
}

test("triage checked producer inventories every fixture and classic retains all source text", () => {
  for (const fixture of contract.fixtures) {
    assert.deepEqual(
      _slots(fixture.input).map((slot) => {
        return slot.slotId;
      }),
      _expected(fixture.input),
    );
    assert.equal(
      _report(fixture.input, getChartSource("arial")).ok,
      true,
      fixture.id,
    );
    assert.doesNotThrow(() => {
      return _render(fixture.input, getChartSource("arial"));
    });
  }
});
test("triage default curated preflight and drawing share every mounted slot", () => {
  for (const font of ["figtreeStudio", "inter", "jetbrainsMono"]) {
    const source = getChartSource(font);
    const report = _report(DEFAULT_INPUT, source);
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    const markup = _render(DEFAULT_INPUT, source);
    for (const measured of Object.values(report.layouts)) {
      const index = Number(measured.slot.fieldPath[1]);
      const positions = [
        [257.7777777777778, 261.6666666666667],
        [55, 440],
        [325, 440],
        [190, 440],
      ];
      const pose = measured.slot.slotId.endsWith(".token")
        ? { x: positions[index][0], y: positions[index][1] + 4 }
        : undefined;
      assertGeospatialSlotPaint(measured, markup, pose);
    }

    assert.deepEqual(
      [...markup.matchAll(/data-text-slot="([^"]+)"/g)]
        .map((match) => {
          return match[1];
        })
        .sort(),
      _expected(DEFAULT_INPUT).sort(),
    );
  }
});
test("triage standalone and structural validation preserve semantic and malformed rejection", () => {
  const capability = stockContracts["coordinate-quality-triage"].textLayout;
  assert.ok(capability);
  for (const input of [
    ...INVALID_INPUTS,
    { ...DEFAULT_INPUT, rows: [DEFAULT_INPUT.rows[0], DEFAULT_INPUT.rows[0]] },
  ]) {
    assert.throws(() => {
      return _slots(input);
    });
    const classic = contract.inputSchema.safeParse(input);
    const structural = capability.structuralSchema.safeParse(input);
    assert.ok(!classic.success && !structural.success);
    assert.deepEqual(structural.error.issues, classic.error.issues);
  }
  assert.deepEqual(
    parseStockInput({ preset: "coordinate-quality-triage" }),
    DEFAULT_INPUT,
  );
});

test("triage curated fixture admissions classify unsupported changed source honestly", () => {
  for (const font of ["figtreeStudio", "inter", "jetbrainsMono"]) {
    for (const fixture of contract.fixtures) {
      const source = getChartSource(font);
      const report = _report(fixture.input, source);
      if (fixture.id === "changed") {
        assert.equal(report.ok, false);
        assert.deepEqual(
          report.issues.map((issue) => {
            return [issue.slotId, issue.reason];
          }),
          [["rows.1.id", "unsupported-sequence"]],
        );
        assert.throws(() => {
          return _render(fixture.input, source);
        }, /rows\.1\.id/);
      } else {
        assert.equal(
          report.ok,
          true,
          `${font}/${fixture.id}: ${JSON.stringify(report.issues)}`,
        );
        for (const frame of [0, 65, 150]) {
          const markup = _render(fixture.input, source, frame);
          assert.deepEqual(
            [...markup.matchAll(/data-text-slot="([^"]+)"/g)]
              .map((match) => {
                return match[1];
              })
              .sort(),
            _expected(fixture.input).sort(),
          );
        }
      }
    }
  }
});

test("geospatial neighboring text reserves every anchored finite count state", async () => {
  const { getGeospatialRawSlot, withGeospatialTextClearance } =
    await import("../presets/geospatial/geospatialTextSlots");
  const { getStockTextLayoutFromSlot } =
    await import("../contracts/stockTextLayout/getStockTextLayoutFromSlot");
  const theme = makeResolvedVideoThemeFromSource(getChartSource());
  const count = getGeospatialRawSlot(theme, {
    item: contract.id,
    slotId: "count",
    fieldPath: ["rows"],
    text: "1",
    envelopeTexts: ["888"],
    x: 0,
    y: 20,
    width: 100,
  });
  const label = getGeospatialRawSlot(theme, {
    item: contract.id,
    slotId: "label",
    fieldPath: ["labels", "total"],
    text: "Label",
    x: 20,
    y: 20,
    width: 100,
  });
  const slots = withGeospatialTextClearance(
    [count, label],
    [{ slotId: "label", left: ["count"] }],
  );
  assert.equal(getStockTextLayoutFromSlot(slots[1]).ok, false);
});

test("triage real font boundary shares canonical key diagnostics with direct drawing", () => {
  const source = (font: string) => {
    return getScopedVideoThemeSource({
      outer: getChartSource(font),
      inner: {
        patches: [
          {
            fontSizes: { geospatialBoundary: "14px" },
            other: {
              video: {
                semantic: {
                  text: {
                    graphic: {
                      data: { size: "$fontSizes.geospatialBoundary" },
                    },
                  },
                },
              },
            },
          },
        ],
      },
    });
  };
  assert.equal(_report(DEFAULT_INPUT, source("figtreeStudio")).ok, true);
  assert.doesNotThrow(() => {
    return _render(DEFAULT_INPUT, source("figtreeStudio"));
  });
  for (const font of ["inter", "jetbrainsMono"]) {
    const report = _report(DEFAULT_INPUT, source(font));
    assert.equal(report.ok, false);
    assert.ok(
      report.issues.some((issue) => {
        return (
          issue.slotId === "rows.0.key" &&
          issue.fieldPath.join(".") === "rows.0" &&
          issue.reason === "height-overflow"
        );
      }),
    );
    assert.throws(() => {
      return _render(DEFAULT_INPUT, source(font));
    }, /rows\.0\.key/);
  }
});
test("triage raw classic role edits remain unbounded and generic validates actual full travel", () => {
  const huge = getGeospatialHugeSource;
  assert.equal(_report(DEFAULT_INPUT, huge("arial")).ok, true);
  assert.doesNotThrow(() => {
    return parseStockInput({
      preset: "coordinate-quality-triage",
      rawInput: DEFAULT_INPUT,
      theme: makeResolvedVideoThemeFromSource(huge("arial")),
    });
  });
  assert.doesNotThrow(() => {
    return _render(DEFAULT_INPUT, huge("arial"));
  });
  assert.equal(_report(DEFAULT_INPUT, huge("figtreeStudio")).ok, false);
  const overshoot = getScopedVideoThemeSource({
    outer: getChartSource(),
    inner: {
      patches: [
        {
          other: {
            video: {
              semantic: {
                motion: {
                  easingProfile: "authored",
                  travel: { easing: [0.25, 0, 0.75, 2] },
                },
              },
            },
          },
        },
      ],
    },
  });
  const report = _report(DEFAULT_INPUT, overshoot);
  assert.equal(report.ok, false);
  assert.ok(
    report.issues.some((issue) => {
      return (
        issue.slotId === "rows.1.token" && issue.field === "availableBounds"
      );
    }),
  );
});
test("triage rough and mixed inherited neighbors fail with contextual source identities", () => {
  const rough = (font: string) => {
    return getScopedVideoThemeSource({
      outer: getChartSource(font),
      inner: {
        patches: [
          {
            other: {
              video: {
                semantic: {
                  sketch: {
                    shape: "$sketch.profile.rough",
                    box: "$sketch.profile.rough",
                  },
                },
              },
            },
          },
        ],
      },
    });
  };
  assert.equal(_report(DEFAULT_INPUT, rough("arial")).ok, true);
  const report = _report(DEFAULT_INPUT, rough("figtreeStudio"));
  assert.ok(
    report.issues.some((issue) => {
      return (
        issue.slotId === "rows.0.key" && issue.reason === "unsupported-geometry"
      );
    }),
  );
  const mixed = getScopedVideoThemeSource({
    outer: getChartSource(),
    inner: {
      patches: [
        {
          other: {
            video: {
              semantic: {
                text: {
                  graphic: { body: { family: "$atomic.fontFamily.arial" } },
                },
              },
            },
          },
        },
      ],
    },
  });
  const mixedReport = _report(DEFAULT_INPUT, mixed);
  assert.ok(
    mixedReport.issues.some((issue) => {
      return (
        issue.slotId === "labels.plotted" &&
        issue.reason === "unsupported-geometry" &&
        issue.relatedSlots?.some((slot) => {
          return slot.slotId === "outcomes.plotted.count";
        })
      );
    }),
  );
  assert.equal(
    _report(DEFAULT_INPUT, getChartSource("jetbrainsMono", 1.3)).ok,
    false,
  );
});
