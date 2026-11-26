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

function _patchStrokeAndDataTheme(
  lineHeight: number,
  scale: number,
  includeTextStroke: boolean,
): VideoThemeSource {
  return fixtures.patchTheme({
    font: "inter",
    lineHeight,
    patch: {
      lineHeights: { selected: String(lineHeight) },
      other: {
        video: {
          atomic: {
            letterSpacing: { selected: 0.4 },
            strokeWidth: { extreme: 12 },
            multiplier: { extreme: scale },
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
                  ...(includeTextStroke
                    ? { stroke: "$atomic.strokeWidth.extreme" }
                    : {}),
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

test("carbon storage enforces same-theme transitive clearance across blank boundary rows", () => {
  const base = stockContracts[preset].fixtures[1].input;
  const sameTheme = fixtures.patchDataText({
    font: "inter",
    lineHeight: 6,
    weight: 700,
    letterSpacing: 0.4,
  });
  const passingControl: Input = {
    ...base,
    boundary: { label: "Site", periodLabel: "2025", includedActivities: " " },
    decision: { actorLabel: "Op", actionLabel: "Act" },
    copy: { ...base.copy, retained: "Retained" },
  };
  const collidingInput: Input = {
    ...passingControl,
    boundary: {
      ...passingControl.boundary,
      periodLabel: "WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW WWWWW",
    },
  };
  assert.equal(
    fixtures.report(preset, passingControl, sameTheme).ok,
    true,
    JSON.stringify(fixtures.report(preset, passingControl, sameTheme).issues),
  );
  const failReport = fixtures.report(preset, collidingInput, sameTheme);
  assert.equal(failReport.ok, false);
  assert.ok(
    _hasIssue(failReport, "boundary.periodLabel", "height-overflow") &&
      _hasIssue(failReport, "decision.actorLabel", "height-overflow"),
    JSON.stringify(failReport.issues),
  );
});

test("carbon storage clears exposed action and disclaimer slots of obstacles", () => {
  const base = stockContracts[preset].defaultInput;
  const actionTheme = fixtures.patchDataText({
    font: "inter",
    lineHeight: 8.5,
    weight: 700,
    letterSpacing: 0.4,
  });
  const exposedAction: Input = {
    ...base,
    decision: {
      ...base.decision,
      actionLabel: "WWWWWWWWWWWWWWWWWWWWWW WWWWWWWWW",
    },
    copy: { ...base.copy, air: "", capture: "", released: "" },
  };
  assert.ok(
    _hasIssue(
      fixtures.report(preset, exposedAction, actionTheme),
      "decision.actionLabel",
      "height-overflow",
    ),
  );
  const exposedDisclaimer: Input = {
    ...base,
    copy: {
      ...base.copy,
      accountingUnit: "",
      massUnit: "",
      disclaimer: "W".repeat(48),
    },
  };
  const disclaimerBounds = _getBounds(
    exposedDisclaimer,
    fixtures.theme("figtreeStudio"),
    "copy.disclaimer",
  );
  assert.ok(Math.abs(disclaimerBounds.y - 551) < 1e-6);
});

test("carbon storage clears exposed boundary slot of the right accounting bracket", () => {
  const base = stockContracts[preset].defaultInput;
  const exposedBoundary: Input = {
    ...base,
    showNetAccounting: false,
    boundary: { ...base.boundary, includedActivities: "W".repeat(44) },
    decision: { actorLabel: " ", actionLabel: " " },
    copy: { ...base.copy, operations: "" },
  };
  const bracketTheme = _patchStrokeAndDataTheme(5.8, 1.4, false);
  assert.ok(
    _hasIssue(
      fixtures.report(preset, exposedBoundary, bracketTheme),
      "boundary.includedActivities",
      "height-overflow",
    ),
  );
});

test("carbon storage clamps extreme post-clearance bounds without emitting invalid-input", () => {
  const denseInput = stockContracts[preset].fixtures[2].input;
  const extremeSource = _patchStrokeAndDataTheme(6, 3, true);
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
