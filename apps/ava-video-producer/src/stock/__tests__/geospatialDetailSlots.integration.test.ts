import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { VideoThemeProvider } from "../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { getTextFitReportFromContent } from "../contracts/stockTextLayout/getTextFitReportFromContent";
import { GeometryDetailBudget } from "../presets/GeometryDetailBudget/GeometryDetailBudget";
import { geometryDetailBudgetContract as contract } from "../presets/GeometryDetailBudget/GeometryDetailBudget.contract";
import {
  DEFAULT_INPUT,
  INVALID_INPUTS,
} from "../presets/GeometryDetailBudget/GeometryDetailBudget.fixtures";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import type { Input } from "../presets/GeometryDetailBudget/GeometryDetailBudget.schema";

function _slots(input: unknown = DEFAULT_INPUT, source = getChartSource()) {
  const capability = stockContracts["geometry-detail-budget"].textLayout;
  assert.ok(capability, "detail declares every painted string without React");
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
      children: createElement(GeometryDetailBudget, {
        input,
        frame,
        accent: "#3caeff",
        id: "detail",
      }),
    }),
  );
}
test("detail pure inventory retains event rows and complete animated count envelopes", () => {
  const slots = _slots();
  assert.deepEqual(
    slots.map((slot) => {
      return slot.slotId;
    }),
    [
      "copy.context",
      "copy.before",
      "copy.after",
      "labels.original",
      "labels.simplified",
      "labels.kept",
      "labels.removed",
      "labels.unit",
      "vertices.kept",
      "vertices.removed",
      "tolerance",
      "events.0",
      "events.1",
      "events.2",
      "events.3",
    ],
  );
  assert.deepEqual(
    slots.find((slot) => {
      return slot.slotId === "vertices.kept";
    })?.envelopeTexts,
    ["0", "1", "2", "3", "4", "5"],
  );
});
test("detail fixed-size fixture paint agrees with pure reports", () => {
  for (const font of ["arial", "figtreeStudio", "inter", "jetbrainsMono"]) {
    for (const fixture of contract.fixtures) {
      const source = getScopedVideoThemeSource({
          outer: getChartSource(font),
          inner: {
            patches: [
              {
                other: {
                  video: {
                    semantic: {
                      text: { graphic: { question: { lineHeight: 1.5 } } },
                    },
                  },
                },
              },
            ],
          },
        }),
        slots = _slots(fixture.input, source);
      const eventCounts: Readonly<Record<string, number>> = {
        default: 4,
        minimum: 1,
        dense: 6,
        changed: 1,
      };
      assert.deepEqual(
        slots.map((slot) => {
          return slot.slotId;
        }),
        [
          "copy.context",
          "copy.before",
          "copy.after",
          "labels.original",
          "labels.simplified",
          "labels.kept",
          "labels.removed",
          "labels.unit",
          "vertices.kept",
          "vertices.removed",
          "tolerance",
          ...Array.from({ length: eventCounts[fixture.id] }, (_, index) => {
            return `events.${index}`;
          }),
        ],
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
      if (font !== "arial") {
        Object.values(report.layouts).forEach((layout) => {
          return assertGeospatialSlotPaint(layout, markup);
        });
      }
    }
  }
});
test("detail structural capability retains original invalid boundaries", () => {
  const capability = stockContracts["geometry-detail-budget"].textLayout;
  assert.ok(capability);
  for (const input of [
    ...INVALID_INPUTS,
    {
      ...DEFAULT_INPUT,
      copy: { ...DEFAULT_INPUT.copy, context: "x".repeat(41) },
    },
  ]) {
    assert.throws(() => {
      return _slots(input);
    });
    const classic = contract.inputSchema.safeParse(input),
      structural = capability.structuralSchema.safeParse(input);
    assert.ok(!classic.success && !structural.success);
    assert.deepEqual(classic.error.issues, structural.error.issues);
  }
});

test("detail unmodified JetBrains question metadata stays a classified unsupported style", () => {
  const source = getChartSource("jetbrainsMono");
  const report = getTextFitReportFromContent({
    item: contract.id,
    revision: 0,
    slots: _slots(DEFAULT_INPUT, source),
  });
  assert.equal(report.ok, false);
  assert.deepEqual(
    report.issues.map((issue) => {
      return [issue.slotId, issue.reason];
    }),
    [
      ["vertices.kept", "line-overlap"],
      ["vertices.removed", "line-overlap"],
    ],
  );
  assert.throws(() => {
    return _render(DEFAULT_INPUT, source);
  }, /vertices.kept/);
});

test("detail full integer hull includes themed negative and overshooting reveal states", () => {
  const source = getScopedVideoThemeSource({
    outer: getChartSource(),
    inner: {
      patches: [
        {
          other: {
            video: {
              semantic: {
                motion: {
                  easingProfile: "authored",
                  reveal: { easing: [0.3, -1, 0.6, 2] },
                },
              },
            },
          },
        },
      ],
    },
  });
  const slots = _slots(DEFAULT_INPUT, source);
  assert.deepEqual(
    slots.find((slot) => {
      return slot.slotId === "vertices.kept";
    })?.envelopeTexts,
    [
      "-5",
      "-4",
      "-3",
      "-2",
      "-1",
      "0",
      "1",
      "2",
      "3",
      "4",
      "5",
      "6",
      "7",
      "8",
      "9",
      "10",
    ],
  );
  const report = getTextFitReportFromContent({
    item: contract.id,
    revision: 0,
    slots,
  });
  assert.equal(report.ok, true, JSON.stringify(report.issues));
  assert.doesNotThrow(() => {
    return _render(DEFAULT_INPUT, source, 120);
  });
});
test("detail native counts retain body family and question size while classic stays unbounded", async () => {
  const { getGeospatialHugeSource } = await import("./geospatialSlotFixtures");
  const source = getScopedVideoThemeSource({
    outer: getGeospatialHugeSource("arial"),
    inner: {
      patches: [
        {
          other: {
            video: {
              semantic: {
                text: {
                  graphic: { question: { size: "$fontSizes.geospatialHuge" } },
                },
              },
            },
          },
        },
      ],
    },
  });
  assert.equal(
    getTextFitReportFromContent({
      item: contract.id,
      revision: 0,
      slots: _slots(DEFAULT_INPUT, source),
    }).ok,
    true,
  );
  assert.doesNotThrow(() => {
    return _render(DEFAULT_INPUT, source);
  });
  const generic = getScopedVideoThemeSource({
    outer: getChartSource("figtreeStudio"),
    inner: {
      patches: [
        {
          other: {
            video: {
              semantic: {
                text: {
                  graphic: {
                    body: { family: "inter" },
                    question: {
                      family: "jetbrainsMono",
                      weight: 700,
                      lineHeight: 1.5,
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
  const count = _slots(DEFAULT_INPUT, generic).find((slot) => {
    return slot.slotId === "vertices.kept";
  })!;
  assert.equal(count.role.fontId, "inter");
  assert.equal(count.role.fontWeight, 700);
  assert.equal(count.tokenPath, "text.graphic.question");
});

test("detail raw counts use actual neighboring ink for all widened integer states", () => {
  const source = getScopedVideoThemeSource({
    outer: getChartSource(),
    inner: {
      patches: [
        {
          fontSizes: { detailCount: "80px" },
          other: {
            video: {
              semantic: {
                motion: {
                  easingProfile: "authored",
                  reveal: { easing: [0.3, -1, 0.6, 2] },
                },
                text: {
                  graphic: {
                    question: {
                      size: "$fontSizes.detailCount",
                      lineHeight: 1.5,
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
    slots: _slots(DEFAULT_INPUT, source),
  });
  assert.equal(report.ok, true, JSON.stringify(report.issues));
  assert.doesNotThrow(() => {
    return _render(DEFAULT_INPUT, source);
  });
});

test("detail mixed native legacy neighbors return structured related-slot failures", () => {
  const source = getScopedVideoThemeSource({
    outer: getChartSource(),
    inner: {
      patches: [
        {
          other: {
            video: {
              semantic: { text: { graphic: { body: { family: "arial" } } } },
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
  assert.equal(report.ok, false);
  assert.ok(
    report.issues.some((issue) => {
      return (
        issue.slotId === "labels.kept" &&
        issue.reason === "unsupported-geometry" &&
        issue.relatedSlots?.some((slot) => {
          return slot.slotId === "vertices.kept";
        })
      );
    }),
  );
});
