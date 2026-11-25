/** Repeating Blocks To Table face, corner, rule, and legacy bounds checks. */
import assert from "node:assert/strict";
import test from "node:test";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { ConflictLatchBlocksReportFixtures as fixtures } from "./ConflictLatchBlocksReportFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextFitReport,
} from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "repeating-blocks-to-table";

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

function _hasIssue(
  report: TextFitReport,
  slotId: string,
  reason: string,
): boolean {
  return report.issues.some((issue) => {
    return issue.slotId === slotId && issue.reason === reason;
  });
}

function _getBounds(
  input: unknown,
  source: VideoThemeSource,
  slotId: string,
): StockTextRectangle {
  const slot = fixtures.slots(preset, input, source).find((candidate) => {
    return candidate.slotId === slotId;
  });
  assert.ok(slot?.availableBounds, slotId);
  return slot.availableBounds;
}

test("repeating blocks to table admits JetBrains Mono and rejects Inter on the same ordinal boundary", () => {
  const boundaryInput = stockContracts[preset].defaultInput;
  const typography = {
    text: {
      graphic: {
        smallCaption: { size: 42, weight: 700 },
      },
    },
  };
  const monoSource = _patchSemantic(typography, "jetbrainsMono");
  const interSource = _patchSemantic(typography, "inter");
  const monoReport = fixtures.report(preset, boundaryInput, monoSource);
  assert.equal(monoReport.ok, true, JSON.stringify(monoReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, boundaryInput, monoSource, 150);
  });
  const interReport = fixtures.report(preset, boundaryInput, interSource);
  assert.equal(interReport.ok, false);
  assert.ok(
    _hasIssue(interReport, "blocks.1.sourceNumber", "word-overflow"),
    JSON.stringify(interReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, interSource, 150);
  }, /blocks\.1\.sourceNumber/);
});

test("repeating blocks to table applies additive transfer-cell corner insets and catches card bottom overflow", () => {
  const base = stockContracts[preset].defaultInput;
  const square = _patchSemantic({ corner: { scale: 0 } }, "inter");
  const rounded = _patchSemantic({ corner: { scale: 3 } }, "inter");
  assert.equal(fixtures.report(preset, base, square).ok, true);

  const squareField = _getBounds(base, square, "cells.0.0.fieldLabel");
  const roundedField = _getBounds(base, rounded, "cells.0.0.fieldLabel");
  assert.ok(
    roundedField.x > squareField.x &&
      roundedField.x + roundedField.width < squareField.x + squareField.width,
    "transfer cell rounded corners shrink fieldLabel bounds additively",
  );

  const threeLineValue = {
    ...base,
    blocks: [
      {
        ...base.blocks[0],
        cells: [
          { fieldId: "action", text: "WWWWWWWW WWWWWWWW gggggg" },
          base.blocks[0].cells[1],
        ],
      },
      base.blocks[1],
    ],
  };
  const spacing = {
    text: { graphic: { data: { weight: 700, letterSpacing: 0.3 } } },
  };
  const compactLine = _patchSemantic(spacing, "inter", 1.35);
  const tallLine = _patchSemantic(spacing, "inter", 1.7);
  assert.equal(fixtures.report(preset, threeLineValue, compactLine).ok, true);
  const tallReport = fixtures.report(preset, threeLineValue, tallLine);
  assert.equal(tallReport.ok, false);
  assert.ok(
    _hasIssue(tallReport, "cells.0.0.value", "height-overflow"),
    JSON.stringify(tallReport.issues),
  );

  const tallSourceHeading = {
    ...base,
    blocks: [
      { ...base.blocks[0], heading: "ŒŒŒŒŒŒ ŒŒŒŒŒŒ ŒŒŒŒgg" },
      base.blocks[1],
    ],
  };
  const cellCoverStyle = _patchSemantic(
    { text: { graphic: { data: { weight: 700, letterSpacing: 0.4 } } } },
    "inter",
    1.4,
  );
  assert.equal(fixtures.report(preset, base, cellCoverStyle).ok, true);
  const coverReport = fixtures.report(
    preset,
    tallSourceHeading,
    cellCoverStyle,
  );
  assert.equal(coverReport.ok, false);
  assert.ok(
    _hasIssue(coverReport, "blocks.0.sourceHeading", "height-overflow"),
    JSON.stringify(coverReport.issues),
  );

  const smallCaptionBase = _getBounds(
    base,
    _patchSemantic(
      { text: { graphic: { smallCaption: { size: 12 } } } },
      "inter",
    ),
    "copy.source",
  );
  const smallCaptionLarge = _getBounds(
    base,
    _patchSemantic(
      { text: { graphic: { smallCaption: { size: 28 } } } },
      "inter",
    ),
    "copy.source",
  );
  assert.ok(
    smallCaptionLarge.y + smallCaptionLarge.height <
      smallCaptionBase.y + smallCaptionBase.height,
    "copy.source bottom tracks measured sourceNumber yMin instead of a hardcoded constant",
  );
});

test("repeating blocks to table rejects mixed legacy smallCaption neighbor when block numbers are shown", () => {
  const input = stockContracts[preset].defaultInput;
  const mixedLegacyReport = fixtures.report(
    preset,
    input,
    getChartSource("figtreeStudio"),
  );
  assert.equal(mixedLegacyReport.ok, false);
  assert.ok(
    _hasIssue(
      mixedLegacyReport,
      "blocks.0.sourceHeading",
      "unsupported-geometry",
    ) &&
      _hasIssue(
        mixedLegacyReport,
        "blocks.0.resultHeading",
        "unsupported-geometry",
      ),
    JSON.stringify(mixedLegacyReport.issues),
  );
});
