/** Aid Cargo Mode Handoff occlusion, corner, hoist, and clearance bounds. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { AidAquiferBatteryBenefitFixtures as fixtures } from "./AidAquiferBatteryBenefitFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextFitReport,
} from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/AidCargoModeHandoff/AidCargoModeHandoff.schema";

const preset = "aid-cargo-mode-handoff";

function _createSingleParcelInput(): Input {
  const base = stockContracts[preset].defaultInput;
  return {
    ...base,
    parcels: [base.parcels[0]],
  };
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
    font: "figtreeStudio",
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

function _patchExtremeOverflowTheme(): VideoThemeSource {
  return fixtures.patchTheme({
    font: "inter",
    lineHeight: 6,
    patch: {
      lineHeights: { selected: "6" },
      other: {
        video: {
          atomic: {
            letterSpacing: { selected: 0.4 },
            strokeWidth: { extreme: 12 },
            multiplier: { extreme: 3 },
          },
          semantic: {
            stroke: {
              default: "$atomic.strokeWidth.extreme",
              scale: "$atomic.multiplier.extreme",
            },
            text: {
              graphic: {
                data: {
                  family: "$atomic.fontFamily.selected",
                  size: "$fontSizes.3xs",
                  weight: "$atomic.fontWeight.bold",
                  lineHeight: "$lineHeights.selected",
                  letterSpacing: "$atomic.letterSpacing.selected",
                  stroke: "$atomic.strokeWidth.extreme",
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

test("aid cargo mode handoff admits single-parcel transfer and catches foreground parcel occlusion", () => {
  const singleParcel = _createSingleParcelInput();
  const multiParcel = stockContracts[preset].defaultInput;
  const figtree = fixtures.theme("figtreeStudio");

  const passReport = fixtures.report(preset, singleParcel, figtree);
  assert.equal(passReport.ok, true, JSON.stringify(passReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, singleParcel, figtree, 47);
  });

  const failReport = fixtures.report(preset, multiParcel, figtree);
  assert.equal(failReport.ok, false);
  assert.ok(
    failReport.issues.some((issue) => {
      return (
        issue.slotId === "parcels.0.ordinal" &&
        (issue.reason === "word-overflow" || issue.reason === "height-overflow")
      );
    }),
    JSON.stringify(failReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, multiParcel, figtree, 47);
  }, /parcels\.0\.ordinal/);
});

function _createPeerClearanceInput(receivingLabel: string): Input {
  const singleParcel = _createSingleParcelInput();
  return {
    ...singleParcel,
    scenarioCaption: `${"W".repeat(24)} ${"W".repeat(23)}`,
    receivingLabel,
    carriers: singleParcel.carriers.map((carrier, index) => {
      return { ...carrier, handoffLabel: `Dock ${index + 1}` };
    }),
    parcels: [{ ...singleParcel.parcels[0], label: "Food" }],
  };
}

test("aid cargo mode handoff enforces obstacle-free vertical clearance between scenarioCaption and receivingLabel", () => {
  const themeSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 3.8,
    weight: 700,
    letterSpacing: 0.25,
  });
  const whitespaceInput = _createPeerClearanceInput("   ");
  const collidingInput = _createPeerClearanceInput("Receiving team");

  const passReport = fixtures.report(preset, whitespaceInput, themeSource);
  assert.equal(passReport.ok, true, JSON.stringify(passReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, whitespaceInput, themeSource, 150);
  });

  const failReport = fixtures.report(preset, collidingInput, themeSource);
  assert.equal(failReport.ok, false);
  assert.ok(
    _hasIssue(failReport, "scenarioCaption", "height-overflow") &&
      _hasIssue(failReport, "receivingLabel", "height-overflow"),
    JSON.stringify(failReport.issues),
  );
  assert.ok(
    _getBounds(collidingInput, themeSource, "scenarioCaption").height <
      _getBounds(whitespaceInput, themeSource, "scenarioCaption").height,
  );
  assert.throws(() => {
    return fixtures.render(preset, collidingInput, themeSource, 150);
  }, /scenarioCaption|receivingLabel/);
});

test("aid cargo mode handoff tightens parcel ordinal bounds under rounded corner scale and bounds receivingLabel above hoist", () => {
  const base = _createSingleParcelInput();
  const twoCarrierHoist: Input = {
    ...base,
    carriers: [base.carriers[0], base.carriers[1]],
    transferMethod: "hoist-and-cart",
  };
  const baseSource = _patchCornerScale(1);
  const roundedSource = _patchCornerScale(3);

  const normalOrdinal = _getBounds(
    twoCarrierHoist,
    baseSource,
    "parcels.0.ordinal",
  );
  const roundedOrdinal = _getBounds(
    twoCarrierHoist,
    roundedSource,
    "parcels.0.ordinal",
  );
  assert.ok(
    roundedOrdinal.x + roundedOrdinal.width <
      normalOrdinal.x + normalOrdinal.width,
    `expected rounded chip corner inset to narrow ordinal bounds: ${JSON.stringify({ normalOrdinal, roundedOrdinal })}`,
  );

  const receivingBounds = _getBounds(
    twoCarrierHoist,
    baseSource,
    "receivingLabel",
  );
  assert.ok(
    receivingBounds.y + receivingBounds.height <= 175.01,
    `expected receivingLabel bounded above hoist y=175, got ${receivingBounds.y + receivingBounds.height}`,
  );
});

function _patchIsolatedLegendOrdinalFailure(): VideoThemeSource {
  return fixtures.patchTheme({
    font: "figtreeStudio",
    lineHeight: 1.5,
    patch: {
      lineHeights: { tightLegend: "1.3" },
      other: {
        video: {
          atomic: { fontFamily: { monoLegend: "jetbrainsMono" } },
          semantic: {
            text: {
              graphic: {
                secondary: {
                  family: "$atomic.fontFamily.monoLegend",
                  size: "$fontSizes.md",
                  weight: "$atomic.fontWeight.regular",
                  lineHeight: "$lineHeights.tightLegend",
                  color: "$color.textMuted",
                },
              },
            },
          },
        },
      },
    },
  });
}

test("aid cargo mode handoff throws directly in CargoParcelLegendOrdinal when only legendOrdinal fails", () => {
  const singleParcel = _createSingleParcelInput();
  const source = _patchIsolatedLegendOrdinalFailure();
  const report = fixtures.report(preset, singleParcel, source);
  assert.equal(report.ok, false);
  assert.ok(
    report.issues.every((issue) => {
      return issue.slotId === "parcels.0.legendOrdinal";
    }) && _hasIssue(report, "parcels.0.legendOrdinal", "line-overlap"),
    JSON.stringify(report.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, singleParcel, source, 150);
  }, /parcels\.0\.legendOrdinal/);
});

test("aid cargo mode handoff clamps extreme post-clearance bounds without emitting invalid-input", () => {
  const dense = stockContracts[preset].fixtures[2].input;
  const extremeSource = _patchExtremeOverflowTheme();
  const slots = fixtures.slots(preset, dense, extremeSource);
  assert.ok(
    slots.every((slot) => {
      return (
        slot.availableBounds === undefined ||
        (slot.availableBounds.width >= 0.01 &&
          slot.availableBounds.height >= 0.01)
      );
    }),
  );

  const report = fixtures.report(preset, dense, extremeSource);
  assert.equal(report.ok, false);
  assert.deepEqual(
    report.issues.filter((issue) => {
      return issue.reason === "invalid-input";
    }),
    [],
  );
});
