/** Sealed Handoff face, flap-slice, corner-inset, and brief-row bounds. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { SealedFoundationUncertaintyWorkFixtures as fixtures } from "./SealedFoundationUncertaintyWorkFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextFitReport,
} from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/SealedHandoff/SealedHandoff.schema";

const preset = "sealed-handoff";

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

function _patchBriefCollisionTheme(): VideoThemeSource {
  return fixtures.patchTheme({
    font: "inter",
    lineHeight: 2.4,
    patch: {
      lineHeights: { selected: "2.4" },
      other: {
        video: {
          atomic: { strokeWidth: { text: 6 } },
          semantic: {
            text: {
              graphic: {
                data: {
                  family: "$atomic.fontFamily.selected",
                  size: "$fontSizes.3xs",
                  weight: "$atomic.fontWeight.bold",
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

test("sealed handoff admits Figtree Studio and rejects Inter on the open lower-flap boundary", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  const figtree = fixtures.theme("figtreeStudio");
  const inter = fixtures.theme("inter");

  assert.equal(fixtures.report(preset, defaultInput, figtree).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, defaultInput, figtree, 150);
  });

  const interReport = fixtures.report(preset, defaultInput, inter);
  assert.equal(interReport.ok, false);
  assert.ok(
    _hasIssue(interReport, "copy.example", "height-overflow"),
    JSON.stringify(interReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, defaultInput, inter, 150);
  }, /copy\.example/);

  const remainSealed: Input = {
    ...defaultInput,
    revealRule: "remain-sealed",
  };
  assert.equal(fixtures.report(preset, remainSealed, inter).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, remainSealed, inter, 150);
  });
});

test("sealed handoff enforces vertical clearance between wrapped brief lines", () => {
  const base = stockContracts[preset].defaultInput;
  const tallBriefInput: Input = {
    ...base,
    revealRule: "remain-sealed",
    copy: { ...base.copy, example: "Fictional metaphor" },
    brief: [
      { id: "line-a", line: `${"W".repeat(35)}g` },
      { id: "line-b", line: "Second line" },
    ],
  };
  const compactSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 1.4,
    weight: 700,
  });
  const tallSource = _patchBriefCollisionTheme();

  const passReport = fixtures.report(preset, tallBriefInput, compactSource);
  assert.equal(passReport.ok, true, JSON.stringify(passReport.issues));
  const failReport = fixtures.report(preset, tallBriefInput, tallSource);
  assert.equal(failReport.ok, false);
  assert.ok(
    _hasIssue(failReport, "brief.0.line", "height-overflow") &&
      _hasIssue(failReport, "brief.1.line", "height-overflow"),
    JSON.stringify(failReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, tallBriefInput, tallSource, 18);
  }, /brief\.[01]\.line/);
});

test("sealed handoff bounds top copy above the peak travel flap apex and keeps address inside its opaque backing", () => {
  const input = stockContracts[preset].defaultInput;
  const baseSource = _patchCornerScale(1);
  const roundedSource = _patchCornerScale(3);

  const stateBounds = _getBounds(input, baseSource, "copy.contents");
  assert.ok(
    stateBounds.y + stateBounds.height < 111 &&
      stateBounds.y + stateBounds.height > 110,
    `expected peak flap apex near 110.48, got ${stateBounds.y + stateBounds.height}`,
  );

  const briefBounds = _getBounds(input, baseSource, "brief.0.line");
  assert.ok(
    Math.abs(briefBounds.x - 24.5) < 1e-6 &&
      Math.abs(briefBounds.y - 16.5) < 1e-6 &&
      Math.abs(briefBounds.width - 487) < 1e-6,
    `expected brief paper inner bounds, got ${JSON.stringify(briefBounds)}`,
  );

  const roundedSender = _getBounds(input, roundedSource, "address.sender");
  assert.ok(
    roundedSender.x >= 28 &&
      roundedSender.x + roundedSender.width <= 508 &&
      roundedSender.y >= 48 &&
      roundedSender.y + roundedSender.height <= 88,
    `expected address.sender inside opaque backing rect, got ${JSON.stringify(roundedSender)}`,
  );
});

test("sealed handoff clamps extreme post-clearance bounds without emitting invalid-input", () => {
  const base = stockContracts[preset].defaultInput;
  const wrappedBrief = `${"W".repeat(17)} ${"W".repeat(17)}`;
  const wrappedAddress = "W".repeat(28);
  const wrappedInput: Input = {
    ...base,
    showExteriorReference: true,
    brief: [
      { id: "line-1", line: wrappedBrief },
      { id: "line-2", line: wrappedBrief },
      { id: "line-3", line: wrappedBrief },
    ],
    address: {
      sender: wrappedAddress,
      recipient: wrappedAddress,
      reference: wrappedAddress,
    },
  };
  const extremeSource = _patchExtremeOverflowTheme();
  const slots = fixtures.slots(preset, wrappedInput, extremeSource);
  assert.ok(
    slots.every((slot) => {
      return (
        slot.availableBounds === undefined ||
        (slot.availableBounds.width >= 0.01 &&
          slot.availableBounds.height >= 0.01)
      );
    }),
  );

  const report = fixtures.report(preset, wrappedInput, extremeSource);
  assert.equal(report.ok, false);
  assert.ok(
    _hasIssue(report, "brief.1.line", "height-overflow") &&
      _hasIssue(report, "brief.2.line", "height-overflow") &&
      _hasIssue(report, "address.recipient", "height-overflow"),
    JSON.stringify(report.issues),
  );
  assert.deepEqual(
    report.issues.filter((issue) => {
      return issue.reason === "invalid-input";
    }),
    [],
  );
});
