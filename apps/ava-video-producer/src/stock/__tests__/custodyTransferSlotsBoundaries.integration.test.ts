/** Custody Transfer face, obstacle, stroke, and clearance bounds. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { CustodyDashboardApertureDetourFixtures as fixtures } from "./CustodyDashboardApertureDetourFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextFitReport,
} from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/CustodyTransfer/CustodyTransfer.schema";

const preset = "custody-transfer";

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
  input: Readonly<Input>,
  source: VideoThemeSource,
  slotId: string,
): StockTextRectangle {
  const slot = fixtures.slots(preset, input, source).find((candidate) => {
    return candidate.slotId === slotId;
  });
  assert.ok(slot?.availableBounds, slotId);
  return slot.availableBounds;
}

function _patchStrokeScale(scale: number): VideoThemeSource {
  return fixtures.patchTheme({
    font: "inter",
    patch: {
      other: {
        video: {
          atomic: { multiplier: { selected: scale } },
          semantic: { stroke: { scale: "$atomic.multiplier.selected" } },
        },
      },
    },
  });
}

test("custody transfer admits JetBrains Mono and rejects Inter on the same detail face boundary", () => {
  const base = stockContracts[preset].defaultInput;
  const boundaryInput: Input = {
    ...base,
    object: {
      ...base.object,
      details: ["W".repeat(24), "Crate labels"],
    },
  };
  const monoSource = fixtures.patchDataText({
    font: "jetbrainsMono",
    lineHeight: 2.0,
    weight: 700,
    letterSpacing: 0.25,
  });
  const interSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.0,
    weight: 700,
    letterSpacing: 0.25,
  });
  const passReport = fixtures.report(preset, boundaryInput, monoSource);
  assert.equal(passReport.ok, true, JSON.stringify(passReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, boundaryInput, monoSource, 150);
  });
  const failReport = fixtures.report(preset, boundaryInput, interSource);
  assert.equal(failReport.ok, false);
  assert.ok(
    _hasIssue(failReport, "object.details.0", "height-overflow") &&
      _hasIssue(failReport, "object.details.1", "height-overflow"),
    JSON.stringify(failReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, interSource, 150);
  }, /object\.details\.0|object\.details\.1/);
});

test("custody transfer enforces obstacle-free vertical clearance between status and object label", () => {
  const base = stockContracts[preset].defaultInput;
  const tallStatusInput: Input = {
    ...base,
    copy: {
      ...base.copy,
      offered: "W".repeat(30),
    },
  };
  const compactSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 1.25,
    weight: 700,
    letterSpacing: 0.4,
  });
  const tallSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.0,
    weight: 700,
    letterSpacing: 0.4,
  });
  const passReport = fixtures.report(preset, tallStatusInput, compactSource);
  assert.equal(passReport.ok, true, JSON.stringify(passReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, tallStatusInput, compactSource, 36);
  });
  const failReport = fixtures.report(preset, tallStatusInput, tallSource);
  assert.equal(failReport.ok, false);
  assert.ok(
    _hasIssue(failReport, "copy.offered", "height-overflow") &&
      _hasIssue(failReport, "object.label", "height-overflow"),
    JSON.stringify(failReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, tallStatusInput, tallSource, 36);
  }, /copy\.offered|object\.label/);
});

test("custody transfer tightens holder and detail bounds against scaled bracket and object strokes", () => {
  const base = stockContracts[preset].defaultInput;
  const detailInput: Input = {
    ...base,
    object: {
      ...base.object,
      details: ["W".repeat(28), "B", "W".repeat(28)],
    },
  };
  const baseSource = _patchStrokeScale(1);
  const heavySource = _patchStrokeScale(3);

  assert.equal(fixtures.report(preset, detailInput, baseSource).ok, true);
  assert.equal(fixtures.report(preset, detailInput, heavySource).ok, true);

  const detailBase = _getBounds(detailInput, baseSource, "object.details.0");
  const detailHeavy = _getBounds(detailInput, heavySource, "object.details.0");
  assert.ok(
    detailHeavy.x > detailBase.x &&
      detailHeavy.x + detailHeavy.width < detailBase.x + detailBase.width,
    `expected heavy stroke to tighten left/right around detail: ${JSON.stringify({ detailBase, detailHeavy })}`,
  );
});

function _patchCrowdedSupportTheme(): VideoThemeSource {
  return fixtures.patchTheme({
    font: "inter",
    lineHeight: 2.3,
    patch: {
      lineHeights: { selected: "2.3" },
      other: {
        video: {
          atomic: {
            multiplier: { triple: 3 },
            strokeWidth: { text: 6 },
          },
          semantic: {
            stroke: { scale: "$atomic.multiplier.triple" },
            text: {
              graphic: {
                data: {
                  family: "$atomic.fontFamily.selected",
                  size: "$fontSizes.3xs",
                  weight: "$atomic.fontWeight.regular",
                  lineHeight: "$lineHeights.selected",
                  stroke: "$atomic.strokeWidth.text",
                  color: "$color.text",
                },
              },
            },
          },
        },
      },
    },
  });
}

test("custody transfer rejects detail overflow into scaled support bar while admitting a shorter control", () => {
  const base = stockContracts[preset].defaultInput;
  const crowdedTheme = _patchCrowdedSupportTheme();
  const clearInput: Input = {
    ...base,
    object: { ...base.object, details: ["Short"] },
  };
  const blockedInput: Input = {
    ...base,
    object: { ...base.object, details: ["A", "B", "WWWWWWWWWWWWWWWWWWWWWWWW"] },
  };
  const passReport = fixtures.report(preset, clearInput, crowdedTheme);
  assert.equal(passReport.ok, true, JSON.stringify(passReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, clearInput, crowdedTheme, 150);
  });
  const failReport = fixtures.report(preset, blockedInput, crowdedTheme);
  assert.equal(failReport.ok, false);
  assert.ok(
    _hasIssue(failReport, "object.details.2", "height-overflow"),
    JSON.stringify(failReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, blockedInput, crowdedTheme, 150);
  }, /object\.details\.2/);
});
