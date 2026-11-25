/** Schema Plan Local Execution painted spans, 12 faces, Classic, and glyphs. */
import assert from "node:assert/strict";
import test from "node:test";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { stockContracts } from "../registry/stockContracts";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import { ReviewPushdownCachePlanFixtures as fixtures } from "./ReviewPushdownCachePlanFixtures";

const preset = "schema-plan-local-execution";

test("schema plan local execution checked paint matches Node preflight across outbound, inbound, and settled frames", () => {
  const input = stockContracts[preset].defaultInput;
  (["figtreeStudio", "inter", "jetbrainsMono"] as const).forEach((font) => {
    const source = fixtures.theme(font);
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, true, `${font}:${JSON.stringify(report.issues)}`);

    const earlyMarkup = fixtures.render(preset, input, source, 30);
    [
      "boundaryLabels.local",
      "boundaryLabels.remote",
      "copy.context",
      "copy.before",
      "localRows.categoryHeader",
      "localRows.measureHeader",
      "localRows.0.category",
      "localRows.0.value",
      "outbound.question",
      "outbound.category",
      "outbound.measure",
    ].forEach((slotId) => {
      assertGeospatialSlotPaint(report.layouts[slotId], earlyMarkup);
    });

    const midMarkup = fixtures.render(preset, input, source, 80);
    [
      "boundaryLabels.outbound",
      "boundaryLabels.inbound",
      "inbound.planLabel",
    ].forEach((slotId) => {
      assertGeospatialSlotPaint(report.layouts[slotId], midMarkup);
    });

    const settledMarkup = fixtures.render(preset, input, source, 150);
    Object.keys(report.layouts)
      .filter((slotId) => {
        return slotId !== "copy.before";
      })
      .forEach((slotId) => {
        assertGeospatialSlotPaint(report.layouts[slotId], settledMarkup);
      });
  });
});

test("schema plan local execution preserves measured spans and literal underlines across all twelve primary face instances", () => {
  const base = stockContracts[preset].defaultInput;
  const input = {
    ...base,
    rows: [
      { id: "a", category: " North\t", value: 2 },
      { id: "b", category: "South", value: 5 },
      { id: "c", category: " North\t", value: 3 },
    ],
    request: {
      ...base.request,
      question: "Total items for  North\t?",
      selectedCategory: " North\t",
    },
  };
  (["figtreeStudio", "inter", "jetbrainsMono"] as const).forEach((font) => {
    ([400, 500, 600, 700] as const).forEach((weight) => {
      const source = getScopedVideoThemeSource({
        outer: fixtures.theme(font, 1.5),
        inner: {
          patches: [
            {
              other: {
                video: {
                  semantic: {
                    text: {
                      graphic: {
                        data: {
                          weight,
                          letterSpacing: 0.04,
                          transform: "uppercase",
                          numeric: "tabular-nums",
                        },
                        smallCaption: { weight },
                      },
                    },
                  },
                },
              },
            },
          ],
        },
      });
      const report = fixtures.report(preset, input, source);
      assert.equal(
        report.ok,
        true,
        `${font}/${weight}:${JSON.stringify(report.issues)}`,
      );
      const catLayout = report.layouts["localRows.0.category"];
      assert.ok(catLayout.profile === "generic");
      assert.equal(catLayout.style.font.fontId, font);
      assert.equal(catLayout.style.font.weight, weight);
      const markup = fixtures.render(preset, input, source, 150);
      assertGeospatialSlotPaint(catLayout, markup);
      assertGeospatialSlotPaint(report.layouts["localResult.category"], markup);
      assertGeospatialSlotPaint(report.layouts["localResult.equals"], markup);
      assert.match(markup, /data-literal-underline=""/);
    });
  });
});

test("schema plan local execution retains large valid Classic data role while generic rejects overflowing literal categories", () => {
  const base = stockContracts[preset].defaultInput;
  const input = {
    ...base,
    rows: [
      { id: "a", category: "WWWWWWWWWWWWWWWW", value: 2 },
      { id: "b", category: "South", value: 5 },
    ],
    request: {
      ...base.request,
      question: "Total WWWWWWWWWWWWWWWW?",
      selectedCategory: "WWWWWWWWWWWWWWWW",
    },
  };
  const largeRole = (font: string) => {
    return getScopedVideoThemeSource({
      outer: fixtures.theme(font),
      inner: {
        patches: [
          {
            other: {
              video: {
                semantic: {
                  text: {
                    graphic: {
                      data: { size: 32, weight: 700, letterSpacing: 0.3 },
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
  assert.equal(fixtures.report(preset, input, largeRole("arial")).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, largeRole("arial"), 150);
  });
  const genericReport = fixtures.report(preset, input, largeRole("inter"));
  assert.equal(genericReport.ok, false);
  assert.ok(
    genericReport.issues.some((issue) => {
      return issue.slotId === "localRows.0.category";
    }),
    JSON.stringify(genericReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, input, largeRole("inter"), 150);
  }, /localRows\.0\.category|localResult\.category/);
});

test("schema plan local execution rejects missing glyphs in both preflight and checked SSR drawing", () => {
  const base = stockContracts[preset].defaultInput;
  const unsupported = {
    ...base,
    rows: [
      { id: "a", category: "界", value: 2 },
      { id: "b", category: "South", value: 5 },
    ],
    request: {
      ...base.request,
      question: "Total 界?",
      selectedCategory: "界",
    },
  };
  const source = fixtures.theme("figtreeStudio");
  const report = fixtures.report(preset, unsupported, source);
  assert.equal(report.ok, false);
  assert.ok(
    report.issues.some((issue) => {
      return (
        issue.slotId === "localRows.0.category" &&
        issue.reason === "unsupported-sequence"
      );
    }),
  );
  assert.throws(() => {
    return fixtures.render(preset, unsupported, source, 150);
  }, /localRows\.0\.category|outbound\.question/);
});
