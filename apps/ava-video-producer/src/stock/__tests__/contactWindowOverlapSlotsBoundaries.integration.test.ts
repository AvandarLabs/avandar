/** Contact Window Overlap face, stencil, clearance, and extreme bounds. */

import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_INPUT,
  fixtures,
} from "../presets/ContactWindowOverlap/ContactWindowOverlap.fixtures";
import { CommunityMaterialComputeContactFixtures as harness } from "./CommunityMaterialComputeContactFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/ContactWindowOverlap/ContactWindowOverlap.schema";

const PRESET = "contact-window-overlap";
const CHANGED_INPUT: Input = fixtures[3].input;

function _hasIssue(
  report: TextFitReport,
  slotId: string,
  reason: string,
): boolean {
  return report.issues.some((issue) => {
    return issue.slotId === slotId && issue.reason === reason;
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

test("contact-window-overlap separates JetBrains Mono from proportional faces at stencil edge", () => {
  const boundaryInput: Input = {
    ...CHANGED_INPUT,
    investigationWindow: {
      ...CHANGED_INPUT.investigationWindow,
      label: "W".repeat(17),
    },
  };
  assert.equal(
    harness.report(PRESET, boundaryInput, harness.theme("jetbrainsMono")).ok,
    true,
  );
  ["figtreeStudio", "inter"].forEach((font) => {
    const failed = harness.report(PRESET, boundaryInput, harness.theme(font));
    assert.equal(failed.ok, false, font);
    assert.ok(
      _hasIssue(failed, "investigationWindow.label", "word-overflow"),
      JSON.stringify(failed.issues),
    );
  });
});

test("contact-window-overlap enforces obstacle-free vertical text clearance between ledger and qualifier", () => {
  const tallTheme = harness.patchDataText({
    font: "figtreeStudio",
    lineHeight: 2.6,
  });
  const controlInput: Input = { ...CHANGED_INPUT };
  const collidingInput: Input = {
    ...CHANGED_INPUT,
    copy: {
      ...CHANGED_INPUT.copy,
      overlap: Array.from({ length: 6 }, () => {
        return "OverlapSummary";
      }).join(" "),
    },
  };
  assert.equal(harness.report(PRESET, controlInput, tallTheme).ok, true);
  const failed = harness.report(PRESET, collidingInput, tallTheme);
  assert.equal(failed.ok, false);
  assert.ok(
    _hasIssue(failed, "ledger.0.label", "height-overflow") &&
      _hasIssue(failed, "copy.qualifier", "height-overflow"),
    JSON.stringify(failed.issues),
  );
});

test("contact-window-overlap flags stencil left-border overlap on default while passing changed", () => {
  const source = harness.theme("figtreeStudio");
  assert.equal(harness.report(PRESET, CHANGED_INPUT, source).ok, true);
  const blocked = harness.report(PRESET, DEFAULT_INPUT, source);
  assert.equal(blocked.ok, false);
  assert.ok(
    _hasIssue(blocked, "investigationWindow.label", "word-overflow"),
    JSON.stringify(blocked.issues),
  );
});

test("contact-window-overlap clamps extreme post-clearance bounds without emitting invalid-input", () => {
  const extremeSource = _patchExtremeTheme();
  const slots = harness.slots(PRESET, DEFAULT_INPUT, extremeSource);
  assert.ok(
    slots.every((slot) => {
      return (
        slot.availableBounds === undefined ||
        (slot.availableBounds.width >= 0.01 &&
          slot.availableBounds.height >= 0.01)
      );
    }),
  );
  const checked = harness.report(PRESET, DEFAULT_INPUT, extremeSource);
  assert.equal(checked.ok, false);
  assert.deepEqual(
    checked.issues.filter((issue) => {
      return issue.reason === "invalid-input";
    }),
    [],
  );
});
