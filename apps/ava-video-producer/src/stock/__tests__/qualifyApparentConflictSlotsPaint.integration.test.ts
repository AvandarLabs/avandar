/** Qualify Apparent Conflict painted spans, 12 faces, Classic, and glyphs. */
import assert from "node:assert/strict";
import test from "node:test";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { stockContracts } from "../registry/stockContracts";
import { ConflictLatchBlocksReportFixtures as fixtures } from "./ConflictLatchBlocksReportFixtures";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";

const preset = "qualify-apparent-conflict";

test("qualify apparent conflict checked paint matches Node preflight across opening, split, crossfade, and settled frames", () => {
  const input = stockContracts[preset].defaultInput;
  (["figtreeStudio", "inter", "jetbrainsMono"] as const).forEach((font) => {
    const source = fixtures.theme(font);
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, true, `${font}:${JSON.stringify(report.issues)}`);

    [36, 72, 108, 150].forEach((frame) => {
      const markup = fixtures.render(preset, input, source, frame);
      Object.keys(report.layouts).forEach((slotId) => {
        assertGeospatialSlotPaint(report.layouts[slotId], markup);
      });
    });
  });
});

test("qualify apparent conflict paints measured claims, mark, and qualifier across all twelve primary face instances", () => {
  const input = stockContracts[preset].defaultInput;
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
                        },
                        mark: { weight },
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
      const markLayout = report.layouts.mark;
      assert.ok(markLayout.profile === "generic");
      assert.equal(markLayout.style.font.fontId, font);
      assert.equal(markLayout.style.font.weight, weight);
      const markup = fixtures.render(preset, input, source, 36);
      assertGeospatialSlotPaint(markLayout, markup);
      assertGeospatialSlotPaint(report.layouts["statements.0.claim"], markup);
      assertGeospatialSlotPaint(report.layouts.qualifier, markup);
    });
  });
});

test("qualify apparent conflict retains Classic unbounded mark while generic rejects oversized mark collision", () => {
  const base = stockContracts[preset].defaultInput;
  const input = {
    ...base,
    statements: [
      { ...base.statements[0], claim: "WWWWWWWWWWWW" },
      { ...base.statements[1], claim: "WWWWWWWWWWWW" },
    ],
  };
  const oversizedMark = (font: string) => {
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
                      mark: { size: 280, weight: 700 },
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
  assert.equal(fixtures.report(preset, input, oversizedMark("arial")).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, oversizedMark("arial"), 36);
  });
  const genericReport = fixtures.report(preset, input, oversizedMark("inter"));
  assert.equal(genericReport.ok, false);
  assert.ok(
    genericReport.issues.some((issue) => {
      return issue.slotId === "mark";
    }),
    JSON.stringify(genericReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, input, oversizedMark("inter"), 36);
  }, /mark|statements\.0\.claim/);
});

test("qualify apparent conflict rejects missing glyphs in both preflight and checked SSR drawing", () => {
  const base = stockContracts[preset].defaultInput;
  const unsupported = {
    ...base,
    openingLabel: "界",
  };
  const source = fixtures.theme("figtreeStudio");
  const report = fixtures.report(preset, unsupported, source);
  assert.equal(report.ok, false);
  assert.ok(
    report.issues.some((issue) => {
      return (
        issue.slotId === "openingLabel" &&
        issue.reason === "unsupported-sequence"
      );
    }),
  );
  assert.throws(() => {
    return fixtures.render(preset, unsupported, source, 36);
  }, /openingLabel/);
});
