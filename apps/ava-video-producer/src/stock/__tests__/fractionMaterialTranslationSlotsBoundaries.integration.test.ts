/** Fraction Material Translation face, notation, and arrangement bounds. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { SocialSectorLearningFixtures as fixtures } from "./SocialSectorLearningFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextFitReport,
} from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/FractionMaterialTranslation/FractionMaterialTranslation.schema";

const preset = "fraction-material-translation";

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
  input: Input,
  source: VideoThemeSource,
  slotId: string,
): StockTextRectangle {
  const slot = fixtures.slots(preset, input, source).find((candidate) => {
    return candidate.slotId === slotId;
  });
  assert.ok(slot?.availableBounds, slotId);
  return slot.availableBounds;
}

function _makeTallMaterialInput(): Input {
  const base = stockContracts[preset].defaultInput;
  return {
    ...base,
    representations: [
      {
        ...base.representations[0],
        materialLabel: `${"W".repeat(8)} ${"W".repeat(8)} WWWg`,
      },
      ...base.representations.slice(1),
    ],
  };
}

test("fraction material translation admits JetBrains Mono and rejects Inter on obstacle-free material-to-notation clearance", () => {
  const boundaryInput = _makeTallMaterialInput();
  const monoSource = fixtures.patchDataText({
    font: "jetbrainsMono",
    lineHeight: 2.35,
    weight: 700,
    letterSpacing: 0.35,
  });
  const interSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.35,
    weight: 700,
    letterSpacing: 0.35,
  });
  assert.equal(fixtures.report(preset, boundaryInput, monoSource).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, boundaryInput, monoSource, 150);
  });
  const interReport = fixtures.report(preset, boundaryInput, interSource);
  assert.equal(interReport.ok, false);
  assert.ok(
    _hasIssue(
      interReport,
      "representations.0.materialLabel",
      "height-overflow",
    ) &&
      _hasIssue(
        interReport,
        "representations.0.fractionNotation",
        "height-overflow",
      ),
    JSON.stringify(interReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, interSource, 150);
  }, /representations\.0\.(materialLabel|fractionNotation)/);
});

test("fraction material translation admits the same tall material label when showFractionNotation is false", () => {
  const tallTheme = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.35,
    weight: 700,
    letterSpacing: 0.35,
  });
  const shownInput = _makeTallMaterialInput();
  const hiddenInput: Input = { ...shownInput, showFractionNotation: false };
  assert.equal(fixtures.report(preset, shownInput, tallTheme).ok, false);
  const hiddenReport = fixtures.report(preset, hiddenInput, tallTheme);
  assert.equal(hiddenReport.ok, true, JSON.stringify(hiddenReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, hiddenInput, tallTheme, 150);
  });
});

test("fraction material translation tightens material top under shared-table descent and tighter column spacing", () => {
  const base = stockContracts[preset].defaultInput;
  const sharedBounds = _getBounds(
    { ...base, resolvedArrangement: "shared-table" },
    fixtures.theme("inter"),
    "representations.0.materialLabel",
  );
  const separateBounds = _getBounds(
    { ...base, resolvedArrangement: "separate-desks" },
    fixtures.theme("inter"),
    "representations.0.materialLabel",
  );
  assert.ok(
    sharedBounds.y > separateBounds.y,
    `expected shared-table desk descent to raise material top: ${sharedBounds.y} vs ${separateBounds.y}`,
  );
  assert.ok(
    sharedBounds.width < separateBounds.width,
    `expected shared-table convergence to narrow material width: ${sharedBounds.width} vs ${separateBounds.width}`,
  );
});
