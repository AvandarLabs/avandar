import assert from "node:assert/strict";
import test from "node:test";
/** Qualify Apparent Conflict painted spans, 12 faces, Classic, and glyphs. */
import { propEq } from "@avandar/utils";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { stockContracts } from "../registry/stockContracts";
import { ConflictLatchBlocksReportFixtures as fixtures } from "./ConflictLatchBlocksReportFixtures";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";

const preset = "qualify-apparent-conflict";

function _patchSemantic(
  semantic: Record<string, unknown>,
  font = "figtreeStudio",
  lineHeight = 1.5,
): VideoThemeSource {
  return getScopedVideoThemeSource({
    outer: fixtures.theme(font, lineHeight),
    inner: { patches: [{ other: { video: { semantic } } }] },
  });
}

test("qualify apparent conflict checked paint matches Node preflight across opening, split, crossfade, and settled frames", () => {
  const input = stockContracts[preset].defaultInput;
  (["figtreeStudio", "inter", "jetbrainsMono"] as const).forEach((font) => {
    const source = _patchSemantic({ stroke: { default: 0 } }, font);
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
      const source = _patchSemantic(
        {
          stroke: { default: 0 },
          text: {
            graphic: {
              data: { weight, letterSpacing: 0.04 },
              mark: { weight },
            },
          },
        },
        font,
      );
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
      { ...base.statements[0], claim: "WWWWWWWWWWWWWWWWWW" },
      { ...base.statements[1], claim: "WWWWWWWWWWWWWWWWWW" },
    ],
  };
  const oversizedMark = (font: string): VideoThemeSource => {
    return _patchSemantic(
      {
        stroke: { default: 0 },
        text: {
          graphic: {
            data: { weight: 700, letterSpacing: 0.2 },
            mark: { size: 160, weight: 700 },
          },
        },
      },
      font,
    );
  };
  assert.equal(fixtures.report(preset, input, oversizedMark("arial")).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, oversizedMark("arial"), 36);
  });
  const genericReport = fixtures.report(preset, input, oversizedMark("inter"));
  assert.equal(genericReport.ok, false);
  assert.ok(
    genericReport.issues.some(propEq("slotId", "mark")),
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
  const source = _patchSemantic({ stroke: { default: 0 } }, "figtreeStudio");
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
