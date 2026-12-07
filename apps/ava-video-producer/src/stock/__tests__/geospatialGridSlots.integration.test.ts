import assert from "node:assert/strict";
import test from "node:test";
import { prop, propEq } from "@avandar/utils";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { VideoThemeProvider } from "../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { getTextFitReportFromContent } from "../contracts/stockTextLayout/getTextFitReportFromContent";
import { SpatialGridBinning } from "../presets/SpatialGridBinning/SpatialGridBinning";
import { spatialGridBinningContract as contract } from "../presets/SpatialGridBinning/SpatialGridBinning.contract";
import {
  DEFAULT_INPUT,
  INVALID_INPUTS,
} from "../presets/SpatialGridBinning/SpatialGridBinning.fixtures";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import type { Input } from "../presets/SpatialGridBinning/SpatialGridBinning.schema";

function _slots(input: unknown = DEFAULT_INPUT, source = getChartSource()) {
  const capability = stockContracts["spatial-grid-binning"].textLayout;
  assert.ok(capability, "grid declares every painted string without React");
  return capability.getSlots({
    input,
    theme: makeResolvedVideoThemeFromSource(source),
    canvas: { width: 960, height: 600 },
  });
}
function _render(input: Input, source = getChartSource(), frame = 150) {
  return renderToStaticMarkup(
    createElement(VideoThemeProvider, {
      source,
      element: "none",
      children: createElement(SpatialGridBinning, {
        input,
        frame,
        accent: "#3caeff",
        id: "grid",
      }),
    }),
  );
}
function _ids(input: Input) {
  return [
    "copy.context",
    "copy.before",
    "copy.after",
    "labels.unit",
    "labels.total",
    "labels.zero",
    "legend.zero",
    "points.total",
    ...Array.from(
      { length: input.grid.rows * input.grid.columns },
      (_, index) => {
        return [`cells.${index}.coordinates`, `cells.${index}.count`];
      },
    ).flat(),
    ...input.points.flatMap((_, index) => {
      return [
        `points.${index}.number`,
        `points.${index}.id`,
        `points.${index}.token`,
      ];
    }),
  ];
}
test("grid inventories include all cells, raw values, moving tokens and source identities", () => {
  contract.fixtures.forEach((fixture) => {
    assert.deepEqual(
      _slots(fixture.input).map(prop("slotId")),
      _ids(fixture.input),
    );
  });
});
type GridFixture = (typeof contract.fixtures)[number];

function _assertRejectedGridPaint(
  fixture: GridFixture,
  source: ReturnType<typeof getChartSource>,
  report: ReturnType<typeof getTextFitReportFromContent>,
  expectedIssues: string[][],
  rejectedSlotPattern: RegExp,
) {
  assert.equal(report.ok, false);
  assert.deepEqual(
    report.issues.map((issue) => {
      return [issue.slotId, issue.reason];
    }),
    expectedIssues,
  );
  assert.throws(() => {
    return _render(fixture.input, source);
  }, rejectedSlotPattern);
}

function _assertPaintedGridLayouts(
  report: ReturnType<typeof getTextFitReportFromContent>,
  markup: string,
) {
  Object.values(report.layouts)
    .filter((layout) => {
      return !layout.slot.slotId.endsWith(".token");
    })
    .forEach((layout) => {
      return assertGeospatialSlotPaint(layout, markup);
    });
}

function _assertGridFixturePaint(font: string, fixture: GridFixture) {
  const source = getChartSource(font),
    slots = _slots(fixture.input, source);
  const report = getTextFitReportFromContent({
    item: contract.id,
    revision: 0,
    slots,
  });
  if (font !== "arial" && fixture.id === "changed") {
    _assertRejectedGridPaint(
      fixture,
      source,
      report,
      [["points.2.id", "unsupported-sequence"]],
      /points.2.id/,
    );
    return;
  }
  if (font === "jetbrainsMono" && fixture.id === "dense") {
    _assertRejectedGridPaint(
      fixture,
      source,
      report,
      [
        ["points.9.token", "height-overflow"],
        ["points.10.token", "height-overflow"],
        ["points.11.token", "height-overflow"],
      ],
      /points.9.token/,
    );
    return;
  }
  assert.equal(
    report.ok,
    true,
    `${font}/${fixture.id}:${JSON.stringify(report.issues)}`,
  );
  const markup = _render(fixture.input, source);
  assert.equal((markup.match(/<text\b/g) ?? []).length, slots.length);
  if (font !== "arial") {
    _assertPaintedGridLayouts(report, markup);
  }
}

test("grid fixed paint agrees with pure layouts and preserves local token frames", () => {
  ["arial", "figtreeStudio", "inter", "jetbrainsMono"].forEach((font) => {
    contract.fixtures.forEach((fixture) => {
      _assertGridFixturePaint(font, fixture);
    });
  });
});
test("grid checked structural capability retains original semantic details", () => {
  const capability = stockContracts["spatial-grid-binning"].textLayout;
  assert.ok(capability);
  [
    ...INVALID_INPUTS,
    {
      ...DEFAULT_INPUT,
      points: [{ ...DEFAULT_INPUT.points[0], id: "x".repeat(13) }],
    },
  ].forEach((input) => {
    assert.throws(() => {
      return _slots(input);
    });
    const classic = contract.inputSchema.safeParse(input),
      structural = capability.structuralSchema.safeParse(input);
    assert.ok(!classic.success && !structural.success);
    assert.deepEqual(classic.error.issues, structural.error.issues);
  });
});

test("grid co-moving token ink and circle bounds receive the identical current pose", () => {
  const source = getChartSource("figtreeStudio");
  const report = getTextFitReportFromContent({
    item: contract.id,
    revision: 0,
    slots: _slots(DEFAULT_INPUT, source),
  });
  assert.equal(report.ok, true);
  (
    [
      [
        0,
        [
          [114, 234],
          [163.5, 250.5],
          [295.5, 250.5],
          [312, 432],
        ],
      ],
      [
        150,
        [
          [470, 220],
          [496, 220],
          [680, 220],
          [680, 370],
        ],
      ],
    ] as const
  ).forEach(([frame, poses]) => {
    const markup = _render(DEFAULT_INPUT, source, frame);
    poses.forEach(([x, y], index) => {
      assertGeospatialSlotPaint(
        report.layouts[`points.${index}.token`],
        markup,
        { x, y },
      );
    });
  });
  const slot = report.layouts["points.0.token"].slot;
  assert.equal(slot.x, 0);
  assert.equal(slot.y, 4);
});

test("grid circle-local validation permits co-moving travel overshoot outside the viewport", () => {
  const source = getScopedVideoThemeSource({
    outer: getChartSource("figtreeStudio"),
    inner: {
      patches: [
        {
          other: {
            video: {
              semantic: {
                motion: {
                  easingProfile: "authored",
                  travel: { easing: [0.3, -1, 0.6, -1] },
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
    slots: _slots(DEFAULT_INPUT, source),
  });
  assert.equal(report.ok, true);
  assert.match(_render(DEFAULT_INPUT, source, 70), /cx="-/);
});

test("grid IDs retain normalized source identity through scoped case changes", () => {
  const input = {
    ...DEFAULT_INPUT,
    points: DEFAULT_INPUT.points.map((point, index) => {
      return index ? point : { ...point, id: "a\tCafe\u0301" };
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
                text: { graphic: { data: { transform: "uppercase" } } },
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
  const layout = report.layouts["points.0.id"];
  assert.ok(layout.profile === "generic");
  assert.equal(layout.slot.text, "a\tCafe\u0301");
  assert.equal(layout.layout.lines[0]?.run.text, "A CAFÉ");
  assertGeospatialSlotPaint(layout, _render(input, source));
});
test("grid classic raw role edits stay unbounded while generic circle ink rejects them", async () => {
  const { getGeospatialHugeSource } = await import("./geospatialSlotFixtures");
  ["arial", "figtreeStudio"].forEach((font) => {
    const source = getGeospatialHugeSource(font);
    const report = getTextFitReportFromContent({
      item: contract.id,
      revision: 0,
      slots: _slots(DEFAULT_INPUT, source),
    });
    assert.equal(report.ok, font === "arial");
    if (font !== "arial") {
      assert.ok(report.issues.some(propEq("slotId", "points.0.token")));
    }
    if (font === "arial") {
      assert.doesNotThrow(() => {
        return _render(DEFAULT_INPUT, source);
      });
    } else {
      assert.throws(() => {
        return _render(DEFAULT_INPUT, source);
      }, /spatial-grid-binning\//);
    }
  });
});

test("grid cell count envelopes enumerate every possible arrival count without frame sampling", () => {
  const slots = _slots();
  assert.deepEqual(
    slots.find(propEq("slotId", "cells.0.count"))?.envelopeTexts,
    ["0", "1", "2"],
  );
  assert.deepEqual(
    slots.find(propEq("slotId", "cells.2.count"))?.envelopeTexts,
    ["0"],
  );
  const report = getTextFitReportFromContent({
    item: contract.id,
    revision: 0,
    slots,
  });
  assert.equal(report.ok, true);
  const source = getChartSource();
  const markup = _render(DEFAULT_INPUT, source, 0);
  const initial = { ...report.layouts["cells.0.count"].slot, text: "0" };
  const initialReport = getTextFitReportFromContent({
    item: contract.id,
    revision: 0,
    slots: [initial],
  });
  assert.equal(initialReport.ok, true);
  assertGeospatialSlotPaint(initialReport.layouts["cells.0.count"], markup);
});

test("grid source caption reserves the actual fixed ghost above the source grid", () => {
  const input = {
    ...DEFAULT_INPUT,
    points: DEFAULT_INPUT.points.map((point, index) => {
      return index ? point : { ...point, x: 0, y: 0 };
    }),
    labels: { ...DEFAULT_INPUT.labels, unit: "g".repeat(30) },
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
                  graphic: { data: { letterSpacing: 0.8, lineHeight: 2.5 } },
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
  assert.ok(
    report.issues.some((issue) => {
      return (
        issue.slotId === "labels.unit" && issue.reason === "height-overflow"
      );
    }),
  );
  const hidden = getTextFitReportFromContent({
    item: contract.id,
    revision: 0,
    slots: _slots({ ...input, showPointGhosts: false }, source),
  });
  assert.ok(
    !hidden.issues.some((issue) => {
      return (
        issue.slotId === "labels.unit" && issue.reason === "height-overflow"
      );
    }),
  );
});
