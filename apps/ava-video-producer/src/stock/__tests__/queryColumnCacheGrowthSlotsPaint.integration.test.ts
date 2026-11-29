import assert from "node:assert/strict";
import test from "node:test";
/** Query Column Cache Growth painted spans, 12 faces, Classic, and glyphs. */
import { propEq } from "@avandar/utils";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { stockContracts } from "../registry/stockContracts";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import { ReviewPushdownCachePlanFixtures as fixtures } from "./ReviewPushdownCachePlanFixtures";

const preset = "query-column-cache-growth";

test("query column cache growth checked paint matches Node preflight across before, missing, and grown frames", () => {
  const input = stockContracts[preset].defaultInput;
  (["figtreeStudio", "inter", "jetbrainsMono"] as const).forEach((font) => {
    const source = fixtures.theme(font);
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, true, `${font}:${JSON.stringify(report.issues)}`);

    const beforeMarkup = fixtures.render(preset, input, source, 24);
    [
      "copy.context",
      "copy.before",
      "setNotation",
      "requests.0.label",
      "requests.1.label",
      "columns.0.label",
      "columns.0.cells.0.0",
      "columns.1.label",
      "columns.1.cells.1.0",
    ].forEach((slotId) => {
      assertGeospatialSlotPaint(report.layouts[slotId], beforeMarkup);
    });

    const missingMarkup = fixtures.render(preset, input, source, 80);
    assertGeospatialSlotPaint(
      report.layouts["missingColumns.0.label"],
      missingMarkup,
    );

    const grownMarkup = fixtures.render(preset, input, source, 150);
    [
      "copy.context",
      "copy.after",
      "requests.0.label",
      "requests.1.label",
      "columns.0.label",
      "columns.1.label",
      "columns.2.label",
      "columns.2.cells.0.0",
      "columns.2.cells.2.0",
    ].forEach((slotId) => {
      assertGeospatialSlotPaint(report.layouts[slotId], grownMarkup);
    });
  });
});

test("query column cache growth preserves measured spans and literal underlines across all twelve primary face instances", () => {
  const base = stockContracts[preset].defaultInput;
  const input = {
    ...base,
    columns: [
      { id: "key", label: "Key", cells: ["A", "B", "B"] },
      { id: "name", label: "Name", cells: [" ", "\t", "A  B"] },
      { id: "value", label: "Items", cells: ["123456789", "4", "4"] },
    ],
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
                        label: { weight },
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
      const cellLayout = report.layouts["columns.1.cells.2.0"];
      assert.ok(cellLayout.profile === "generic");
      assert.equal(cellLayout.style.font.fontId, font);
      assert.equal(cellLayout.style.font.weight, weight);
      const markup = fixtures.render(preset, input, source, 150);
      assertGeospatialSlotPaint(cellLayout, markup);
      assertGeospatialSlotPaint(report.layouts["columns.2.cells.0.0"], markup);
      assertGeospatialSlotPaint(report.layouts["columns.2.cells.0.1"], markup);
      assert.match(markup, /data-literal-underline=""/);
    });
  });
});

test("query column cache growth retains large valid Classic data role while generic rejects overflowing literal cells", () => {
  const base = stockContracts[preset].defaultInput;
  const input = {
    ...base,
    columns: [
      { id: "key", label: "Key", cells: ["WWWWWWWW", "B", "B"] },
      { id: "name", label: "Name", cells: ["Ash", "Birch", "Birch"] },
      { id: "value", label: "Items", cells: ["2", "4", "4"] },
    ],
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
    genericReport.issues.some(propEq("slotId", "columns.0.cells.0.0")),
    JSON.stringify(genericReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, input, largeRole("inter"), 150);
  }, /columns\.0\.cells\.0\.0/);
});

test("query column cache growth rejects missing glyphs in both preflight and checked SSR drawing", () => {
  const base = stockContracts[preset].defaultInput;
  const unsupported = {
    ...base,
    columns: [
      { id: "key", label: "Key", cells: ["界", "B", "B"] },
      ...base.columns.slice(1),
    ],
  };
  const source = fixtures.theme("figtreeStudio");
  const report = fixtures.report(preset, unsupported, source);
  assert.equal(report.ok, false);
  assert.ok(
    report.issues.some((issue) => {
      return (
        issue.slotId === "columns.0.cells.0.0" &&
        issue.reason === "unsupported-sequence"
      );
    }),
  );
  assert.throws(() => {
    return fixtures.render(preset, unsupported, source, 150);
  }, /columns\.0\.cells\.0\.0/);
});
