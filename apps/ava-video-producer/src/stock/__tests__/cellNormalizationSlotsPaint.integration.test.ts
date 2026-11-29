import assert from "node:assert/strict";
import test from "node:test";
/** Cell Normalization painted spans, 12 faces, Classic, and missing glyphs. */
import { propEq } from "@avandar/utils";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { stockContracts } from "../registry/stockContracts";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import { NormalizationFocusLeaseSpliceFixtures as fixtures } from "./NormalizationFocusLeaseSpliceFixtures";

const preset = "cell-normalization";

test("cell normalization checked paint matches Node preflight across setup and settled frames", () => {
  const input = stockContracts[preset].defaultInput;
  (["figtreeStudio", "inter", "jetbrainsMono"] as const).forEach((font) => {
    const source = fixtures.theme(font);
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, true, `${font}:${JSON.stringify(report.issues)}`);

    const setupMarkup = fixtures.render(preset, input, source, 36);
    [
      "title",
      "headings.primary.original",
      "headings.primary.result",
      "headings.comparison",
      "rows.0.before",
      "rows.0.after",
      "rows.0.retained",
      "rows.0.editSublabel",
      "rows.0.editLabel",
      "rows.1.before",
      "rows.1.after",
      "rows.2.before",
      "rows.2.retained",
    ].forEach((slotId) => {
      assertGeospatialSlotPaint(report.layouts[slotId], setupMarkup);
    });

    const settledMarkup = fixtures.render(preset, input, source, 150);
    [
      "title",
      "headings.primary.result",
      "headings.comparison",
      "rows.0.after",
      "rows.0.retained",
      "rows.0.editSublabel",
      "rows.0.editLabel",
      "rows.1.after",
      "rows.1.retained",
      "rows.2.before",
      "rows.2.retained",
      "rows.2.editLabel",
    ].forEach((slotId) => {
      assertGeospatialSlotPaint(report.layouts[slotId], settledMarkup);
    });
  });
});

test("cell normalization paints measured whitespace markers and labels across all twelve primary face instances", () => {
  const input = stockContracts[preset].fixtures[4].input;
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
                        },
                        value: { weight },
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
      const beforeLayout = report.layouts["rows.1.before"];
      assert.ok(beforeLayout.profile === "generic");
      assert.equal(beforeLayout.style.font.fontId, font);
      assert.equal(beforeLayout.style.font.weight, weight);
      const markup = fixtures.render(preset, input, source, 36);
      assertGeospatialSlotPaint(beforeLayout, markup);
      assertGeospatialSlotPaint(report.layouts["rows.0.editLabel"], markup);
      assert.ok(markup.includes('aria-label="  A  B  "'));
    });
  });
});

test("cell normalization retains Classic unbounded value role while generic rejects overflowing literal cells", () => {
  const base = stockContracts[preset].defaultInput;
  const input = {
    ...base,
    rows: [
      {
        id: "wide",
        before: "WWWWWWWWWWWWWWWWWWWWWWWW",
        after: "WWWWWWWWWWWWWWWWWWWWWWWW",
        editLabel: "Unchanged",
      },
      base.rows[1],
    ],
  };
  const largeValue = (font: string) => {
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
                      value: { size: 32, weight: 700 },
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
  assert.equal(fixtures.report(preset, input, largeValue("arial")).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, largeValue("arial"), 150);
  });
  const genericReport = fixtures.report(preset, input, largeValue("inter"));
  assert.equal(genericReport.ok, false);
  assert.ok(
    genericReport.issues.some(propEq("slotId", "rows.0.before")),
    JSON.stringify(genericReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, input, largeValue("inter"), 150);
  }, /rows\.0\.before/);
});

test("cell normalization rejects missing glyphs and raw newlines in generic mode while retaining Classic", () => {
  const base = stockContracts[preset].defaultInput;
  const unsupported = {
    ...base,
    rows: [
      { id: "cjk", before: "界", after: "Bay A", editLabel: "Clean" },
      base.rows[1],
    ],
  };
  const source = fixtures.theme("figtreeStudio");
  const report = fixtures.report(preset, unsupported, source);
  assert.equal(report.ok, false);
  assert.ok(
    report.issues.some((issue) => {
      return (
        issue.slotId === "rows.0.before" &&
        issue.reason === "unsupported-sequence"
      );
    }),
  );
  assert.throws(() => {
    return fixtures.render(preset, unsupported, source, 36);
  }, /rows\.0\.before/);

  const rawBreak = {
    ...stockContracts[preset].fixtures[4].input,
    showWhitespace: false,
  };
  assert.equal(
    fixtures.report(preset, rawBreak, fixtures.theme("arial")).ok,
    true,
  );
  const genericBreakReport = fixtures.report(preset, rawBreak, source);
  assert.equal(genericBreakReport.ok, false);
  assert.ok(
    genericBreakReport.issues.some((issue) => {
      return (
        issue.slotId === "rows.1.before" && issue.reason === "invalid-input"
      );
    }),
    JSON.stringify(genericBreakReport.issues),
  );
});
