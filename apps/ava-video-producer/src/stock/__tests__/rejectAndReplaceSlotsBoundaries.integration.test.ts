/** Reject and Replace face, link, edge-cap, marker, and panel bounds. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { PriorityRejectRevisionScheduleFixtures as fixtures } from "./PriorityRejectRevisionScheduleFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextFitReport,
} from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/RejectAndReplace/RejectAndReplace.schema";

const preset = "reject-and-replace";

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

function _patchRoundEdgeStroke(scale: number): VideoThemeSource {
  return fixtures.patchTheme({
    font: "inter",
    patch: {
      other: {
        video: {
          atomic: { multiplier: { selected: scale } },
          semantic: { stroke: { scale: "$atomic.multiplier.selected" } },
        },
      },
      components: {
        Edge: {
          defaultProps: {
            cap: "round",
          },
        },
      },
    },
  });
}

function _patchMarkerOverlapTheme(lineHeight: number): VideoThemeSource {
  return fixtures.patchTheme({
    font: "inter",
    lineHeight,
    patch: {
      lineHeights: { selected: String(lineHeight) },
      other: {
        video: {
          atomic: {
            fontWeight: { selected: 700 },
            letterSpacing: { selected: 0.4 },
            multiplier: { triple: 3 },
          },
          semantic: {
            stroke: { scale: "$atomic.multiplier.triple" },
            text: {
              graphic: {
                data: {
                  family: "$atomic.fontFamily.selected",
                  size: "$fontSizes.3xs",
                  weight: "$atomic.fontWeight.selected",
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

test("reject and replace admits JetBrains Mono and rejects Inter when criterion hits the criterion link", () => {
  const base = stockContracts[preset].defaultInput;
  const boundaryInput: Input = {
    ...base,
    showCriterionLink: true,
    criterion: `${"W".repeat(50)}g`,
  };
  const monoSource = fixtures.patchDataText({
    font: "jetbrainsMono",
    lineHeight: 1.9,
    weight: 700,
    letterSpacing: 0.4,
  });
  const interSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 1.9,
    weight: 700,
    letterSpacing: 0.4,
  });
  assert.equal(fixtures.report(preset, boundaryInput, monoSource).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, boundaryInput, monoSource, 150);
  });
  const interReport = fixtures.report(preset, boundaryInput, interSource);
  assert.equal(interReport.ok, false);
  assert.ok(
    _hasIssue(interReport, "criterion", "height-overflow"),
    JSON.stringify(interReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, interSource, 150);
  }, /criterion/);
});

test("reject and replace admits the same tall criterion when showCriterionLink is off", () => {
  const base = stockContracts[preset].defaultInput;
  const interSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 1.9,
    weight: 700,
    letterSpacing: 0.4,
  });
  const linkedInput: Input = {
    ...base,
    showCriterionLink: true,
    criterion: `${"W".repeat(50)}g`,
  };
  const unlinkedInput: Input = { ...linkedInput, showCriterionLink: false };
  assert.equal(fixtures.report(preset, linkedInput, interSource).ok, false);
  const passReport = fixtures.report(preset, unlinkedInput, interSource);
  assert.equal(passReport.ok, true, JSON.stringify(passReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, unlinkedInput, interSource, 150);
  });
});

test("reject and replace tightens criterion bottom by round edge cap and narrows the shrinking rejected panel", () => {
  const input = stockContracts[preset].defaultInput;
  const normalEdge = _patchRoundEdgeStroke(1);
  const heavyEdge = _patchRoundEdgeStroke(3);
  const criterionNormal = _getBounds(input, normalEdge, "criterion");
  const criterionHeavy = _getBounds(input, heavyEdge, "criterion");
  assert.ok(
    criterionHeavy.y + criterionHeavy.height <
      criterionNormal.y + criterionNormal.height &&
      criterionHeavy.y + criterionHeavy.height < 145,
    "round edge cap outsets criterion link top above 145 under heavier stroke scale",
  );
  const rejectedReason = _getBounds(input, normalEdge, "rejected.reason");
  const replacementReason = _getBounds(input, normalEdge, "replacement.reason");
  assert.ok(
    rejectedReason.width < replacementReason.width,
    `expected shrunk rejected width < replacement width, got ${rejectedReason.width} vs ${replacementReason.width}`,
  );
});

test("reject and replace rejects decisionLabels.rejected when two tall lines collide with the scaled marker", () => {
  const base = stockContracts[preset].defaultInput;
  const tallDecisionInput: Input = {
    ...base,
    decisionLabels: {
      ...base.decisionLabels,
      rejected: `${"W".repeat(15)}g`,
    },
  };
  const compactSource = _patchMarkerOverlapTheme(1.5);
  const tallSource = _patchMarkerOverlapTheme(2.4);
  assert.equal(
    fixtures.report(preset, tallDecisionInput, compactSource).ok,
    true,
  );
  const failReport = fixtures.report(preset, tallDecisionInput, tallSource);
  assert.equal(failReport.ok, false);
  assert.ok(
    _hasIssue(failReport, "decisionLabels.rejected", "height-overflow"),
    JSON.stringify(failReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, tallDecisionInput, tallSource, 150);
  }, /decisionLabels\.rejected/);
});

test("reject and replace enforces obstacle-free vertical clearance between rejected label and reason", () => {
  const base = stockContracts[preset].defaultInput;
  const clearanceInput: Input = {
    ...base,
    rejected: {
      ...base.rejected,
      label: `${"W".repeat(11)} ${"W".repeat(11)}g`,
    },
  };
  const compactSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.0,
    weight: 700,
    letterSpacing: 0.4,
  });
  const tallSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.4,
    weight: 700,
    letterSpacing: 0.4,
  });
  const passReport = fixtures.report(preset, clearanceInput, compactSource);
  assert.equal(passReport.ok, true, JSON.stringify(passReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, clearanceInput, compactSource, 150);
  });
  const failReport = fixtures.report(preset, clearanceInput, tallSource);
  assert.equal(failReport.ok, false);
  assert.ok(
    _hasIssue(failReport, "rejected.label", "height-overflow") &&
      _hasIssue(failReport, "rejected.reason", "height-overflow"),
    JSON.stringify(failReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, clearanceInput, tallSource, 150);
  }, /rejected\.(label|reason)/);
});
