/** Repeating Blocks To Table painted spans, 12 faces, Classic, and glyphs. */
import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getBlockCellGeometryFromFrame } from "../presets/RepeatingBlocksToTable/getBlockCellGeometryFromFrame";
import { stockContracts } from "../registry/stockContracts";
import { ConflictLatchBlocksReportFixtures as fixtures } from "./ConflictLatchBlocksReportFixtures";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";

const preset = "repeating-blocks-to-table";

test("repeating blocks to table checked paint matches Node preflight across source, slide, and settled frames", () => {
  const input = stockContracts[preset].defaultInput;
  (["figtreeStudio", "inter", "jetbrainsMono"] as const).forEach((font) => {
    const source = fixtures.theme(font);
    const theme = makeResolvedVideoThemeFromSource(source);
    const motion = makeVideoMotionFromTokens(theme.semantic.motion);
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, true, `${font}:${JSON.stringify(report.issues)}`);

    const sourceMarkup = fixtures.render(preset, input, source, 36);
    const sourceCellPose = getBlockCellGeometryFromFrame({
      input,
      frame: 36,
      blockIndex: 0,
      fieldIndex: 0,
      motion,
    });
    const sourceFieldSlot = fixtures
      .slots(preset, input, source)
      .find((candidate) => {
        return candidate.slotId === "cells.0.0.fieldLabel";
      });
    assert.ok(sourceFieldSlot && sourceFieldSlot.policy !== "single-line");
    const sourceFieldLayout = getStockTextLayoutFromSlot({
      ...sourceFieldSlot,
      x: sourceCellPose.x + 10,
      y: sourceCellPose.y - 30,
      width: sourceCellPose.width - 20,
      availableBounds: undefined,
    });
    assert.equal(sourceFieldLayout.ok, true);
    assertGeospatialSlotPaint(sourceFieldLayout.value, sourceMarkup);

    [80, 150].forEach((frame) => {
      const markup = fixtures.render(preset, input, source, frame);
      assertGeospatialSlotPaint(report.layouts["copy.context"], markup);
      assertGeospatialSlotPaint(report.layouts["copy.source"], markup);
      assertGeospatialSlotPaint(report.layouts["copy.result"], markup);
      assertGeospatialSlotPaint(report.layouts["fields.0.label"], markup);
      assertGeospatialSlotPaint(
        report.layouts["blocks.0.sourceHeading"],
        markup,
      );
      assertGeospatialSlotPaint(
        report.layouts["blocks.0.sourceNumber"],
        markup,
      );
      const cellPose = getBlockCellGeometryFromFrame({
        input,
        frame,
        blockIndex: 0,
        fieldIndex: 0,
        motion,
      });
      assertGeospatialSlotPaint(
        report.layouts["cells.0.0.fieldLabel"],
        markup,
        {
          x: cellPose.x + 10,
          y: cellPose.y - 30,
        },
      );
      assertGeospatialSlotPaint(report.layouts["cells.0.0.value"], markup, {
        x: cellPose.x + 10,
        y: cellPose.y + 25,
      });
    });

    const settledMarkup = fixtures.render(preset, input, source, 150);
    assertGeospatialSlotPaint(
      report.layouts["blocks.0.resultHeading"],
      settledMarkup,
    );
    assertGeospatialSlotPaint(
      report.layouts["blocks.0.resultNumber"],
      settledMarkup,
    );
  });
});

test("repeating blocks to table paints measured labels and ordinals across all twelve primary face instances", () => {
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
                        data: { weight, letterSpacing: 0.02 },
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
      const numberLayout = report.layouts["blocks.0.resultNumber"];
      assert.ok(numberLayout.profile === "generic");
      assert.equal(numberLayout.style.font.fontId, font);
      assert.equal(numberLayout.style.font.weight, weight);
      const markup = fixtures.render(preset, input, source, 150);
      assertGeospatialSlotPaint(numberLayout, markup);
      assertGeospatialSlotPaint(report.layouts["cells.0.0.value"], markup);
    });
  });
});

test("repeating blocks to table retains Classic unbounded ordinal while generic rejects oversized ordinal collision", () => {
  const input = stockContracts[preset].defaultInput;
  const oversizedOrdinal = (font: string) => {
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
                      smallCaption: { size: 64, weight: 700 },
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
  assert.equal(
    fixtures.report(preset, input, oversizedOrdinal("arial")).ok,
    true,
  );
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, oversizedOrdinal("arial"), 150);
  });
  const genericReport = fixtures.report(
    preset,
    input,
    oversizedOrdinal("inter"),
  );
  assert.equal(genericReport.ok, false);
  assert.ok(
    genericReport.issues.some((issue) => {
      return issue.slotId === "blocks.0.sourceNumber";
    }),
    JSON.stringify(genericReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, input, oversizedOrdinal("inter"), 150);
  }, /blocks\.0\.(sourceNumber|sourceHeading)/);
});

test("repeating blocks to table rejects missing glyphs in both preflight and checked SSR drawing", () => {
  const base = stockContracts[preset].defaultInput;
  const unsupported = {
    ...base,
    missingLabel: "界",
  };
  const source = fixtures.theme("figtreeStudio");
  const report = fixtures.report(preset, unsupported, source);
  assert.equal(report.ok, false);
  assert.ok(
    report.issues.some((issue) => {
      return (
        issue.slotId === "cells.1.1.value" &&
        issue.reason === "unsupported-sequence"
      );
    }),
  );
  assert.throws(() => {
    return fixtures.render(preset, unsupported, source, 150);
  }, /cells\.1\.1\.value/);
});
