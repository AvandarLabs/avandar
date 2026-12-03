/** Component Material Return face, corner, clearance, and foot boundaries. */

import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import {
  DEFAULT_INPUT,
  fixtures,
} from "../presets/ComponentMaterialReturn/ComponentMaterialReturn.fixtures";
import { CommunityMaterialComputeContactFixtures as harness } from "./CommunityMaterialComputeContactFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextFitReport,
} from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/ComponentMaterialReturn/ComponentMaterialReturn.schema";

const PRESET = "component-material-return";
const APPLIANCE_DEFAULT: Input = {
  ...DEFAULT_INPUT,
  assemblyShape: "appliance",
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
  const slot = harness.slots(PRESET, input, source).find((candidate) => {
    return candidate.slotId === slotId;
  });
  assert.ok(slot?.availableBounds, slotId);
  return slot.availableBounds;
}

function _patchCornerScale(cornerScale: number): VideoThemeSource {
  return harness.patchTheme({
    font: "inter",
    patch: {
      other: {
        video: {
          atomic: { multiplier: { corner: cornerScale } },
          semantic: { corner: { scale: "$atomic.multiplier.corner" } },
        },
      },
    },
  });
}

function _patchExtremeTheme(): VideoThemeSource {
  return harness.patchTheme({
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
            corner: { scale: "$atomic.multiplier.extreme" },
            stroke: {
              default: "$atomic.strokeWidth.extreme",
              emphasis: "$atomic.strokeWidth.extreme",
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

test("component-material-return separates Figtree Studio from Inter on decision-to-caption clearance", () => {
  const boundaryInput: Input = {
    ...APPLIANCE_DEFAULT,
    decision: {
      ...APPLIANCE_DEFAULT.decision,
      actorLabel: "W".repeat(34),
    },
  };
  const figtree = harness.patchDataText({
    font: "figtreeStudio",
    lineHeight: 2.6,
  });
  const inter = harness.patchDataText({ font: "inter", lineHeight: 2.6 });
  assert.equal(harness.report(PRESET, boundaryInput, figtree).ok, true);
  const failed = harness.report(PRESET, boundaryInput, inter);
  assert.equal(failed.ok, false);
  assert.ok(
    _hasIssue(failed, "decision.actorLabel", "height-overflow") &&
      _hasIssue(failed, "copy.returned", "height-overflow"),
    JSON.stringify(failed.issues),
  );
});

test("component-material-return enforces obstacle-free vertical text clearance between legend rows", () => {
  const tallInter = harness.patchDataText({
    font: "inter",
    lineHeight: 3.3,
    letterSpacing: 0.1,
  });
  const controlInput: Input = {
    ...APPLIANCE_DEFAULT,
    parts: [
      { ...APPLIANCE_DEFAULT.parts[0], label: "Shell" },
      ...APPLIANCE_DEFAULT.parts.slice(1),
    ],
  };
  const collidingInput: Input = {
    ...APPLIANCE_DEFAULT,
    parts: [
      { ...APPLIANCE_DEFAULT.parts[0], label: "W".repeat(22) },
      ...APPLIANCE_DEFAULT.parts.slice(1),
    ],
  };
  assert.equal(harness.report(PRESET, controlInput, tallInter).ok, true);
  const failed = harness.report(PRESET, collidingInput, tallInter);
  assert.equal(failed.ok, false);
  assert.ok(
    _hasIssue(failed, "legend.0", "height-overflow") &&
      _hasIssue(failed, "legend.3", "height-overflow"),
    JSON.stringify(failed.issues),
  );
});

test("component-material-return keeps symmetric transitive clearance across a whitespace reuse label on the same theme", () => {
  const source = harness.patchDataText({
    font: "inter",
    lineHeight: 8.5,
    letterSpacing: 0.25,
  });
  const controlInput: Input = {
    ...APPLIANCE_DEFAULT,
    copy: { ...APPLIANCE_DEFAULT.copy, returned: "Returned", reuse: " " },
  };
  const collidingInput: Input = {
    ...controlInput,
    copy: {
      ...controlInput.copy,
      returned: "W".repeat(30),
    },
  };
  assert.equal(harness.report(PRESET, controlInput, source).ok, true);
  const failed = harness.report(PRESET, collidingInput, source);
  assert.equal(failed.ok, false);
  assert.ok(
    _hasIssue(failed, "copy.returned", "height-overflow") &&
      _hasIssue(failed, "copy.replacement", "height-overflow"),
    JSON.stringify(failed.issues),
  );
});

test("component-material-return tightens part-box bounds additively with rounded corners", () => {
  const sharpBounds = _getBounds(
    APPLIANCE_DEFAULT,
    _patchCornerScale(0),
    "items.4.ordinal",
  );
  const roundedBounds = _getBounds(
    APPLIANCE_DEFAULT,
    _patchCornerScale(2),
    "items.4.ordinal",
  );
  assert.ok(
    roundedBounds.x > sharpBounds.x &&
      roundedBounds.x + roundedBounds.width < sharpBounds.x + sharpBounds.width,
    JSON.stringify({ sharpBounds, roundedBounds }),
  );
});

test("component-material-return flags module-foot collision while passing appliance dial clearance", () => {
  const source = harness.theme("figtreeStudio");
  assert.equal(harness.report(PRESET, APPLIANCE_DEFAULT, source).ok, true);
  const moduleReport = harness.report(PRESET, DEFAULT_INPUT, source);
  assert.equal(moduleReport.ok, false);
  assert.ok(_hasIssue(moduleReport, "quantities.returned", "height-overflow"));
});

test("component-material-return clamps extreme post-clearance bounds without emitting invalid-input", () => {
  const denseInput = fixtures[2].input;
  const extremeSource = _patchExtremeTheme();
  const slots = harness.slots(PRESET, denseInput, extremeSource);
  assert.ok(
    slots.every((slot) => {
      return (
        slot.availableBounds === undefined ||
        (slot.availableBounds.width >= 0.01 &&
          slot.availableBounds.height >= 0.01)
      );
    }),
  );
  const checked = harness.report(PRESET, denseInput, extremeSource);
  assert.equal(checked.ok, false);
  assert.deepEqual(
    checked.issues.filter(propEq("reason", "invalid-input")),
    [],
  );
});
