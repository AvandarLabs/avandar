/** Carbon Storage Accounting bracket, ribbon, clearance, and clamp bounds. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { BoundaryBoundedCarbonCatchmentFixtures as fixtures } from "./BoundaryBoundedCarbonCatchmentFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextFitReport,
} from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/CarbonStorageAccounting/CarbonStorageAccounting.schema";

const preset = "carbon-storage-accounting";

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
              heavy: "$atomic.strokeWidth.extreme",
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

test("carbon storage admits JetBrains Mono and rejects Figtree on the dense net-heading bracket tip", () => {
  const denseInput = stockContracts[preset].fixtures[2].input;
  const jetbrains = fixtures.theme("jetbrainsMono");
  const figtree = fixtures.theme("figtreeStudio");
  assert.equal(fixtures.report(preset, denseInput, jetbrains).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, denseInput, jetbrains, 150);
  });
  const figtreeReport = fixtures.report(preset, denseInput, figtree);
  assert.equal(figtreeReport.ok, false);
  assert.ok(
    _hasIssue(figtreeReport, "copy.net", "height-overflow"),
    JSON.stringify(figtreeReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, denseInput, figtree, 150);
  }, /copy\.net/);
});

test("carbon storage enforces obstacle-free vertical clearance between actor and action labels", () => {
  const base = stockContracts[preset].defaultInput;
  const wrappedActorInput: Input = {
    ...base,
    decision: {
      ...base.decision,
      actorLabel: "WWWWWWWWWWWWWWWWWWWWWWWWWW WWWWg",
    },
  };
  const compactSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 1.4,
    weight: 700,
    letterSpacing: 0.25,
  });
  const tallSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.4,
    weight: 700,
    letterSpacing: 0.25,
  });
  const passReport = fixtures.report(preset, wrappedActorInput, compactSource);
  assert.equal(passReport.ok, true, JSON.stringify(passReport.issues));
  const failReport = fixtures.report(preset, wrappedActorInput, tallSource);
  assert.equal(failReport.ok, false);
  assert.ok(
    _hasIssue(failReport, "decision.actorLabel", "height-overflow") &&
      _hasIssue(failReport, "decision.actionLabel", "height-overflow"),
    JSON.stringify(failReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, wrappedActorInput, tallSource, 150);
  }, /decision\.act(or|ion)Label/);
});

test("carbon storage enforces same-theme transitive clearance across blank decision copy", () => {
  const base = stockContracts[preset].defaultInput;
  const sameTheme = fixtures.patchDataText({
    font: "inter",
    lineHeight: 6,
    weight: 700,
    letterSpacing: 0.25,
  });
  const passingControl: Input = {
    ...base,
    decision: { actorLabel: "Site", actionLabel: "   " },
    copy: { ...base.copy, air: "Air" },
  };
  const collidingInput: Input = {
    ...base,
    decision: {
      actorLabel: "WWWWWWWWWWWWWWWWWW WWWWWWWWWWWWg",
      actionLabel: "   ",
    },
    copy: { ...base.copy, air: "Air" },
  };
  assert.equal(
    fixtures.report(preset, passingControl, sameTheme).ok,
    true,
    JSON.stringify(fixtures.report(preset, passingControl, sameTheme).issues),
  );
  const failReport = fixtures.report(preset, collidingInput, sameTheme);
  assert.equal(failReport.ok, false);
  assert.ok(
    _hasIssue(failReport, "decision.actorLabel", "height-overflow") &&
      _hasIssue(failReport, "copy.air", "height-overflow"),
    JSON.stringify(failReport.issues),
  );
});

test("carbon storage keeps net quantities and operators inside the U-bracket below net heading", () => {
  const input = stockContracts[preset].defaultInput;
  const source = fixtures.theme("figtreeStudio");
  const retainedBounds = _getBounds(input, source, "net.retained");
  assert.ok(
    retainedBounds.x >= 536 &&
      retainedBounds.x + retainedBounds.width <= 658 &&
      retainedBounds.y + retainedBounds.height <= 549,
    `expected net.retained inside U-bracket left of minus, got ${JSON.stringify(retainedBounds)}`,
  );
  const minusBounds = _getBounds(input, source, "net.subtractionMark");
  assert.ok(
    minusBounds.y > 445 && minusBounds.y + minusBounds.height <= 549,
    `expected net.subtractionMark bounded below copy.net and above U-bracket, got ${JSON.stringify(minusBounds)}`,
  );
  const resultBounds = _getBounds(input, source, "net.result");
  assert.ok(
    resultBounds.x >= 802 &&
      resultBounds.x + resultBounds.width <= 924 &&
      resultBounds.y + resultBounds.height <= 549,
    `expected net.result inside U-bracket right of equals, got ${JSON.stringify(resultBounds)}`,
  );
});

test("carbon storage clamps extreme post-clearance bounds without emitting invalid-input", () => {
  const denseInput = stockContracts[preset].fixtures[2].input;
  const extremeSource = _patchExtremeOverflowTheme();
  const slots = fixtures.slots(preset, denseInput, extremeSource);
  assert.ok(
    slots.every((slot) => {
      return (
        slot.availableBounds === undefined ||
        (slot.availableBounds.width >= 0.01 &&
          slot.availableBounds.height >= 0.01)
      );
    }),
  );
  const report = fixtures.report(preset, denseInput, extremeSource);
  assert.equal(report.ok, false);
  assert.ok(
    report.issues.some((issue) => {
      return issue.reason === "height-overflow";
    }),
    JSON.stringify(report.issues),
  );
  assert.deepEqual(
    report.issues.filter((issue) => {
      return issue.reason === "invalid-input";
    }),
    [],
  );
});
