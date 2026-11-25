/** Plugin Capability Install face, corner, tally, and clearance bounds. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { PluginTransferSnapshotLeakFixtures as fixtures } from "./PluginTransferSnapshotLeakFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextFitReport,
} from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/PluginCapabilityInstall/PluginCapabilityInstall.schema";

const preset = "plugin-capability-install";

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

function _patchCornerScale(scale: number): VideoThemeSource {
  return fixtures.patchTheme({
    font: "inter",
    patch: {
      other: {
        video: {
          atomic: { multiplier: { selected: scale } },
          semantic: { corner: { scale: "$atomic.multiplier.selected" } },
        },
      },
    },
  });
}

function _patchHeavyDefaultStroke(): VideoThemeSource {
  return fixtures.patchTheme({
    font: "inter",
    patch: {
      other: {
        video: {
          atomic: {
            strokeWidth: { max: 12 },
            multiplier: { triple: 3 },
          },
          semantic: {
            stroke: {
              default: "$atomic.strokeWidth.max",
              scale: "$atomic.multiplier.triple",
            },
          },
        },
      },
    },
  });
}

test("plugin capability install admits JetBrains Mono and rejects Inter on the same fieldLabel face boundary", () => {
  const base = stockContracts[preset].defaultInput;
  const boundaryInput: Input = {
    ...base,
    utility: {
      ...base.utility,
      fieldLabel: "WWWWWWWWWWWWWWWWWWWWWWWWWW",
    },
  };
  const faceTheme = (font: string): VideoThemeSource => {
    return fixtures.patchDataText({
      font,
      lineHeight: 1.5,
      weight: 700,
      letterSpacing: 0.35,
    });
  };
  const monoSource = faceTheme("jetbrainsMono");
  const interSource = faceTheme("inter");
  assert.equal(fixtures.report(preset, boundaryInput, monoSource).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, boundaryInput, monoSource, 150);
  });
  const interReport = fixtures.report(preset, boundaryInput, interSource);
  assert.equal(interReport.ok, false);
  assert.ok(
    _hasIssue(interReport, "utility.fieldLabel", "line-overflow") ||
      _hasIssue(interReport, "utility.fieldLabel", "word-overflow"),
    JSON.stringify(interReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, interSource, 150);
  }, /utility\.fieldLabel/);
});

test("plugin capability install enforces additive corner insets for cards, stencil, module, and enclosing socket", () => {
  const base = stockContracts[preset].defaultInput;
  const squareSource = _patchCornerScale(0);
  const roundedSource = _patchCornerScale(3);
  assert.equal(fixtures.report(preset, base, squareSource).ok, true);
  const squareCategory = _getBounds(
    base,
    squareSource,
    "records.0.categoryLabel",
  );
  const roundedCategory = _getBounds(
    base,
    roundedSource,
    "records.0.categoryLabel",
  );
  assert.ok(
    roundedCategory.x > squareCategory.x &&
      roundedCategory.x + roundedCategory.width <
        squareCategory.x + squareCategory.width,
    "scaled record and stencil corner radii shrink categoryLabel bounds additively",
  );
  const squareUtility = _getBounds(base, squareSource, "utility.label");
  const roundedUtility = _getBounds(base, roundedSource, "utility.label");
  assert.ok(
    roundedUtility.x > squareUtility.x &&
      roundedUtility.x + roundedUtility.width <
        squareUtility.x + squareUtility.width,
    "scaled module and enclosing socket corners shrink utility.label bounds additively",
  );
});

test("plugin capability install enforces obstacle-free vertical clearance between records heading and fieldLabel", () => {
  const base = stockContracts[preset].defaultInput;
  const headingInput: Input = {
    ...base,
    copy: {
      ...base.copy,
      records: "WWWWWWWWWWW WWWWWWWWWWWW WWWWWWWWWWW",
    },
  };
  const compactSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 1.3,
    weight: 700,
    letterSpacing: 0.4,
  });
  const tallSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 1.9,
    weight: 700,
    letterSpacing: 0.4,
  });
  const passReport = fixtures.report(preset, headingInput, compactSource);
  assert.equal(passReport.ok, true, JSON.stringify(passReport.issues));
  const failReport = fixtures.report(preset, headingInput, tallSource);
  assert.equal(failReport.ok, false);
  assert.ok(
    _hasIssue(failReport, "copy.records", "height-overflow") &&
      _hasIssue(failReport, "utility.fieldLabel", "height-overflow"),
    JSON.stringify(failReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, headingInput, tallSource, 150);
  }, /copy\.records|utility\.fieldLabel/);
});

test("plugin capability install tightens category count bounds against scaled tally-mark strokes", () => {
  const denseInput = stockContracts[preset].fixtures[2].input;
  const baseSource = fixtures.theme("inter");
  const heavySource = _patchHeavyDefaultStroke();
  assert.equal(fixtures.report(preset, denseInput, baseSource).ok, true);
  assert.equal(fixtures.report(preset, denseInput, heavySource).ok, true);
  const baseCount = _getBounds(denseInput, baseSource, "categories.0.count");
  const heavyCount = _getBounds(denseInput, heavySource, "categories.0.count");
  const expectedMarkRight = 768 + 7 * 16.875 + 18;
  assert.ok(
    heavyCount.x > baseCount.x &&
      Math.abs(heavyCount.x - expectedMarkRight) < 1e-6,
    `expected count left ${heavyCount.x} to match heavy rightmost tally mark ${expectedMarkRight}`,
  );
});
