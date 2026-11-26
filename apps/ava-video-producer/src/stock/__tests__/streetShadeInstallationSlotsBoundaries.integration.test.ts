/** Street Shade Installation face, obstacle, stroke, and clearance bounds. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { SpecimenStormwaterStratifiedShadeFixtures as fixtures } from "./SpecimenStormwaterStratifiedShadeFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextFitReport,
} from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/StreetShadeInstallation/StreetShadeInstallation.schema";

const preset = "street-shade-installation";

type PassRejectOptions = {
  input: Readonly<Input>;
  failInput?: Readonly<Input>;
  passSource: VideoThemeSource;
  failSource: VideoThemeSource;
  expectedSlots: readonly string[];
  frame: number;
};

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

function _patchHairlineStroke(
  scale: number,
  hairline: number,
): VideoThemeSource {
  return fixtures.patchTheme({
    font: "inter",
    lineHeight: 2.6,
    patch: {
      lineHeights: { selected: "2.6" },
      other: {
        video: {
          atomic: {
            multiplier: { selected: scale },
            strokeWidth: { hairlineSelected: hairline },
            letterSpacing: { selected: 0.35 },
          },
          semantic: {
            stroke: {
              scale: "$atomic.multiplier.selected",
              hairline: "$atomic.strokeWidth.hairlineSelected",
            },
            text: {
              graphic: {
                data: {
                  family: "$atomic.fontFamily.selected",
                  size: "$fontSizes.3xs",
                  weight: "$atomic.fontWeight.bold",
                  lineHeight: "$lineHeights.selected",
                  letterSpacing: "$atomic.letterSpacing.selected",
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

function _patchExtremeTheme(): VideoThemeSource {
  return fixtures.patchTheme({
    font: "inter",
    lineHeight: 5,
    patch: {
      lineHeights: { selected: "5" },
      other: {
        video: {
          atomic: {
            letterSpacing: { selected: 0.4 },
            strokeWidth: { extreme: 12 },
            multiplier: { extreme: 3 },
          },
          semantic: {
            stroke: {
              hairline: "$atomic.strokeWidth.extreme",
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

function _assertPassAndReject(options: Readonly<PassRejectOptions>): void {
  const { input, passSource, failSource, expectedSlots, frame } = options;
  const failInput = options.failInput ?? input;
  const passReport = fixtures.report(preset, input, passSource);
  assert.equal(passReport.ok, true, JSON.stringify(passReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, passSource, frame);
  });
  const failReport = fixtures.report(preset, failInput, failSource);
  assert.equal(failReport.ok, false);
  expectedSlots.forEach((slotId) => {
    assert.ok(
      _hasIssue(failReport, slotId, "height-overflow"),
      JSON.stringify(failReport.issues),
    );
  });
  const pattern = expectedSlots
    .map((id) => {
      return id.replaceAll(".", "\\.");
    })
    .join("|");
  assert.throws(() => {
    return fixtures.render(preset, failInput, failSource, frame);
  }, new RegExp(pattern));
}

test("street shade installation admits JetBrains Mono and rejects Inter on the reference condition face boundary", () => {
  const base = stockContracts[preset].defaultInput;
  const boundaryInput: Input = {
    ...base,
    referenceCondition: "W".repeat(42),
  };
  _assertPassAndReject({
    input: boundaryInput,
    passSource: fixtures.patchDataText({
      font: "jetbrainsMono",
      weight: 700,
      lineHeight: 3.0,
    }),
    failSource: fixtures.patchDataText({
      font: "inter",
      weight: 700,
      lineHeight: 3.0,
    }),
    expectedSlots: ["referenceCondition", "decision.actionLabel"],
    frame: 150,
  });
});

test("street shade installation enforces obstacle-free vertical clearance between installation label and zone label", () => {
  const base = stockContracts[preset].defaultInput;
  const tallLegendInput: Input = {
    ...base,
    installations: base.installations.map((item, index) => {
      return index === 0 ? { ...item, label: "W".repeat(28) } : item;
    }),
  };
  _assertPassAndReject({
    input: tallLegendInput,
    passSource: fixtures.patchDataText({
      font: "inter",
      weight: 700,
      letterSpacing: 0.35,
      lineHeight: 1.4,
    }),
    failSource: fixtures.patchDataText({
      font: "inter",
      weight: 700,
      letterSpacing: 0.35,
      lineHeight: 2.0,
    }),
    expectedSlots: ["installations.0.label", "installations.0.zoneLabel"],
    frame: 150,
  });
});

test("street shade installation rejects header intrusion from scaled footprint hairline stroke while admitting light stroke", () => {
  const base = stockContracts[preset].defaultInput;
  const isolatedInput: Input = {
    ...base,
    zones: base.zones.map((zone, index) => {
      return { ...zone, label: index === 0 ? "Stop" : "Plaza" };
    }),
    installations: base.installations.map((item, index) => {
      return { ...item, label: index === 0 ? "Awning" : "Canopy" };
    }),
    copy: { ...base.copy, added: "W".repeat(28) },
  };
  const lightStroke = _patchHairlineStroke(1, 1);
  const heavyStroke = _patchHairlineStroke(3, 12);
  const lightBounds = _getBounds(isolatedInput, lightStroke, "copy.added");
  const heavyBounds = _getBounds(isolatedInput, heavyStroke, "copy.added");
  assert.ok(
    heavyBounds.y + heavyBounds.height < lightBounds.y + lightBounds.height &&
      heavyBounds.y + heavyBounds.height <= 147,
    JSON.stringify({ lightBounds, heavyBounds }),
  );
  _assertPassAndReject({
    input: isolatedInput,
    passSource: lightStroke,
    failSource: heavyStroke,
    expectedSlots: ["copy.added"],
    frame: 150,
  });
});

test("street shade installation clamps extreme post-clearance bounds without emitting invalid-input", () => {
  const dense = stockContracts[preset].fixtures[2].input;
  const extremeSource = _patchExtremeTheme();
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
  assert.throws(() => {
    return fixtures.render(preset, dense, extremeSource, 150);
  });
});
