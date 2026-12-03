/** Fraction Material Translation face, notation, and arrangement bounds. */

import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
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

test("fraction material translation enforces obstacle-free vertical text clearance between material label and caption", () => {
  const base = _makeTallMaterialInput();
  const themeSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 3.4,
    weight: 700,
    letterSpacing: 0.35,
  });
  const whitespaceInput: Input = {
    ...base,
    showFractionNotation: false,
    caption: "   ",
  };
  const collidingInput: Input = {
    ...whitespaceInput,
    caption: base.caption,
  };
  const passReport = fixtures.report(preset, whitespaceInput, themeSource);
  assert.equal(passReport.ok, true, JSON.stringify(passReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, whitespaceInput, themeSource, 150);
  });
  const failReport = fixtures.report(preset, collidingInput, themeSource);
  assert.equal(failReport.ok, false);
  assert.ok(
    _hasIssue(
      failReport,
      "representations.0.materialLabel",
      "height-overflow",
    ) && _hasIssue(failReport, "caption", "height-overflow"),
    JSON.stringify(failReport.issues),
  );
  assert.ok(
    _getBounds(collidingInput, themeSource, "representations.0.materialLabel")
      .height <
      _getBounds(
        whitespaceInput,
        themeSource,
        "representations.0.materialLabel",
      ).height,
  );
  assert.throws(() => {
    return fixtures.render(preset, collidingInput, themeSource, 150);
  }, /representations\.0\.materialLabel|caption/);
});

test("fraction material translation clamps extreme-theme post-clearance bounds without invalid-input issues", () => {
  const input = stockContracts[preset].defaultInput;
  const extremeSource = fixtures.extremeTheme();
  const slots = fixtures.slots(preset, input, extremeSource);
  assert.ok(
    slots.every((slot) => {
      return (
        slot.availableBounds === undefined ||
        (slot.availableBounds.width >= 0.01 &&
          slot.availableBounds.height >= 0.01)
      );
    }),
  );
  const report = fixtures.report(preset, input, extremeSource);
  assert.equal(
    report.issues.some(propEq("reason", "invalid-input")),
    false,
    JSON.stringify(report.issues),
  );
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
