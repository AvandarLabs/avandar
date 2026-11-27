/** Travel Time Network Frontier face, marker, stroke, and clearance bounds. */

import assert from "node:assert/strict";
import test from "node:test";
import { getTextFitReportFromContent } from "../contracts/stockTextLayout/getTextFitReportFromContent";
import { getTravelFrontierClearanceRelations } from "../presets/TravelTimeNetworkFrontier/getTravelTimeNetworkFrontierTextSlots/getTravelFrontierClearanceRelations";
import {
  STOCK_TEXT_CANVAS,
  withStockTextClearance,
} from "../primitives/stockTextSlots";
import { stockContracts } from "../registry/stockContracts";
import { SurveillanceTravelVaccinationReunionFixtures as fixtures } from "./SurveillanceTravelVaccinationReunionFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextFitReport,
  TextSlot,
} from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/TravelTimeNetworkFrontier/TravelTimeNetworkFrontier.schema";

const preset = "travel-time-network-frontier";
const BOLD_WIDE = { weight: 700, letterSpacing: 0.4 } as const;

type StrokeThemeOptions = {
  scale: number;
  strokeWidth?: number;
  isExtreme?: boolean;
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

function _patchStrokeTheme(
  options: Readonly<StrokeThemeOptions>,
): VideoThemeSource {
  const { scale, strokeWidth, isExtreme = false } = options;
  const atomic = {
    multiplier: { selected: scale },
    ...(strokeWidth !== undefined
      ? { strokeWidth: { selected: strokeWidth } }
      : {}),
  };
  const stroke = {
    scale: "$atomic.multiplier.selected",
    ...(strokeWidth !== undefined
      ? { default: "$atomic.strokeWidth.selected" }
      : {}),
    ...(isExtreme ? { emphasis: "$atomic.strokeWidth.selected" } : {}),
  };
  return fixtures.patchTheme({
    font: "inter",
    ...(isExtreme ? { lineHeight: 5, ...BOLD_WIDE, strokeWidth } : {}),
    patch: { other: { video: { atomic, semantic: { stroke } } } },
  });
}

function _checkWhitespacePeerCollision(
  input: Readonly<Input>,
  source: VideoThemeSource,
): TextFitReport {
  const peerSlots: TextSlot[] = fixtures
    .slots(preset, input, source)
    .map((slot) => {
      return {
        ...slot,
        y: slot.slotId === "nodes.2.label" ? 160 : slot.y,
        availableBounds: STOCK_TEXT_CANVAS,
      };
    });
  return getTextFitReportFromContent({
    item: preset,
    revision: 0,
    slots: withStockTextClearance(
      peerSlots,
      getTravelFrontierClearanceRelations(input),
    ),
  });
}

test("travel frontier admits JetBrains Mono and rejects Inter on the mode label face boundary", () => {
  const boundaryInput: Input = {
    ...stockContracts[preset].defaultInput,
    modeLabel: "W".repeat(34),
  };
  const monoSource = fixtures.patchDataText({
    font: "jetbrainsMono",
    lineHeight: 2.5,
    ...BOLD_WIDE,
  });
  const interSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.5,
    ...BOLD_WIDE,
  });
  assert.equal(fixtures.report(preset, boundaryInput, monoSource).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, boundaryInput, monoSource, 150);
  });
  const interReport = fixtures.report(preset, boundaryInput, interSource);
  assert.equal(interReport.ok, false);
  assert.ok(_hasIssue(interReport, "modeLabel", "height-overflow"));
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, interSource, 150);
  }, /modeLabel/);
});

test("travel frontier tightens destination marker interior bounds against scaled circle stroke", () => {
  const input = stockContracts[preset].defaultInput;
  const baseBounds = _getBounds(
    input,
    _patchStrokeTheme({ scale: 1 }),
    "nodes.0.marker",
  );
  const heavyBounds = _getBounds(
    input,
    _patchStrokeTheme({ scale: 3 }),
    "nodes.0.marker",
  );
  assert.ok(
    heavyBounds.height < baseBounds.height &&
      Math.abs(heavyBounds.height - 14) < 1e-6,
    `expected heavy marker inner height 14, got ${heavyBounds.height}`,
  );
  const overflowingReport = fixtures.report(
    preset,
    input,
    _patchStrokeTheme({ scale: 3, strokeWidth: 6 }),
  );
  assert.equal(overflowingReport.ok, false);
  assert.ok(_hasIssue(overflowingReport, "nodes.0.marker", "height-overflow"));
});

test("travel frontier enforces obstacle-free vertical clearance between mode label and budget", () => {
  const stackedInput: Input = {
    ...stockContracts[preset].defaultInput,
    modeLabel: "W".repeat(34),
  };
  const compact = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.0,
    ...BOLD_WIDE,
  });
  const tall = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.5,
    ...BOLD_WIDE,
  });
  assert.equal(fixtures.report(preset, stackedInput, compact).ok, true);
  const tallReport = fixtures.report(preset, stackedInput, tall);
  assert.equal(tallReport.ok, false);
  assert.ok(
    _hasIssue(tallReport, "modeLabel", "height-overflow") &&
      _hasIssue(tallReport, "budgetMinutes", "height-overflow"),
  );
  assert.throws(() => {
    return fixtures.render(preset, stackedInput, tall, 150);
  }, /modeLabel|budgetMinutes/);
});

test("travel frontier skips whitespace ledger label transitively across adjacent nodes", () => {
  const base = stockContracts[preset].defaultInput;
  const style = fixtures.patchDataText({
    font: "inter",
    lineHeight: 1.6,
    weight: 700,
  });
  const pairedInput: Input = {
    ...base,
    nodes: base.nodes.map((node, index) => {
      return index === 1 ? { ...node, label: " " } : node;
    }),
  };
  assert.equal(fixtures.report(preset, pairedInput, style).ok, true);
  const colliding = _checkWhitespacePeerCollision(pairedInput, style);
  assert.equal(colliding.ok, false);
  assert.ok(_hasIssue(colliding, "nodes.0.label", "height-overflow"));
  assert.ok(_hasIssue(colliding, "nodes.2.label", "height-overflow"));
});

test("travel frontier clamps extreme post-clearance bounds without emitting invalid-input", () => {
  const dense = stockContracts[preset].fixtures[2].input;
  const extremeSource = _patchStrokeTheme({
    scale: 3,
    strokeWidth: 12,
    isExtreme: true,
  });
  [stockContracts[preset].defaultInput, dense].forEach((input) => {
    const slots = fixtures.slots(preset, input, extremeSource);
    assert.ok(
      slots.every((slot) => {
        return (
          slot.availableBounds === undefined ||
          (slot.availableBounds.width >= 0.01 &&
            slot.availableBounds.height >= 0.01)
        );
      }),
    );
    const report = fixtures.report(preset, input, extremeSource);
    assert.equal(report.ok, false);
    assert.deepEqual(
      report.issues.filter((issue) => {
        return issue.reason === "invalid-input";
      }),
      [],
    );
  });
});

test("travel frontier enforces cross-column vertical clearance across blank ledger labels", () => {
  const dense = stockContracts[preset].fixtures[2].input;
  const blankBelowInput: Input = {
    ...dense,
    showCosts: false,
    nodes: dense.nodes.map((node, index) => {
      return index === 0
        ? { ...node, label: "WWWWWWWW WWWWWWW" }
        : { ...node, label: "" };
    }),
  };
  const wideIndexSource = fixtures.patchTheme({
    font: "inter",
    lineHeight: 2.2,
    weight: 700,
    letterSpacing: 0.2,
    patch: { fontSizes: { xs: "34px" } },
  });
  const report = fixtures.report(preset, blankBelowInput, wideIndexSource);
  assert.equal(report.ok, false);
  assert.ok(
    _hasIssue(report, "nodes.0.label", "height-overflow") &&
      _hasIssue(report, "nodes.1.index", "height-overflow"),
  );
});

test("travel frontier scopes road cost vertical clearance per column without blaming other columns", () => {
  const dense = stockContracts[preset].fixtures[2].input;
  const railStyle = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.4,
    weight: 700,
    letterSpacing: 0.2,
  });
  const column3Input: Input = {
    ...dense,
    showCosts: true,
    roads: dense.roads.map((road, index) => {
      return { ...road, id: index === 3 ? "WWWWWWWWWWWW" : `r${index}` };
    }),
  };
  assert.equal(fixtures.report(preset, column3Input, railStyle).ok, true);
  const column0Input: Input = {
    ...column3Input,
    roads: dense.roads.map((road, index) => {
      return index === 0
        ? { ...road, id: "WWWWWWWWWWWW" }
        : index === 4
          ? { ...road, id: "", minutes: 20 }
          : { ...road, id: `r${index}` };
    }),
  };
  const column0IssueSlotIds = new Set(
    fixtures.report(preset, column0Input, railStyle).issues.map((issue) => {
      return issue.slotId;
    }),
  );
  assert.equal(column0IssueSlotIds.has("roads.0.id"), true);
  assert.equal(column0IssueSlotIds.has("roads.4.minutes"), true);
  ["roads.5.id", "roads.5.minutes", "roads.6.id", "roads.6.minutes"].forEach(
    (slotId) => {
      assert.equal(column0IssueSlotIds.has(slotId), false, slotId);
    },
  );
});
