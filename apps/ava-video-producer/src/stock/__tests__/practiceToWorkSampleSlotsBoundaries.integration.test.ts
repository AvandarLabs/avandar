/** Practice To Work Sample face, clearance, material, and tool boundaries. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { HandoverConvoyPracticeSatchelFixtures as fixtures } from "./HandoverConvoyPracticeSatchelFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextFitReport,
} from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/PracticeToWorkSample/PracticeToWorkSample.schema";

const preset = "practice-to-work-sample";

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

test("practice to work sample admits JetBrains Mono and rejects Inter when learnerLabel hits the learner head", () => {
  const base = stockContracts[preset].fixtures[1].input;
  const boundaryInput: Input = {
    ...base,
    learnerLabel: `${"W".repeat(19)}g`,
  };
  const monoSource = fixtures.patchDataText({
    font: "jetbrainsMono",
    lineHeight: 1.9,
    weight: 700,
    letterSpacing: 0.15,
  });
  const interSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 1.9,
    weight: 700,
    letterSpacing: 0.15,
  });
  assert.equal(fixtures.report(preset, boundaryInput, monoSource).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, boundaryInput, monoSource, 68);
  });
  const interReport = fixtures.report(preset, boundaryInput, interSource);
  assert.equal(interReport.ok, false);
  assert.ok(
    _hasIssue(interReport, "learnerLabel", "height-overflow"),
    JSON.stringify(interReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, interSource, 68);
  }, /learnerLabel/);
});

test("practice to work sample enforces obstacle-free vertical text clearance between applicationLabel and caption", () => {
  const base = stockContracts[preset].fixtures[1].input;
  const clearanceInput: Input = {
    ...base,
    caption: "Example caption",
    workpieces: {
      ...base.workpieces,
      applicationLabel: "WWWWWWWW WWWWWWWW WWWWWg",
    },
  };
  const compactSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 1.5,
    weight: 700,
    letterSpacing: 0.4,
  });
  const tallSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 1.9,
    weight: 700,
    letterSpacing: 0.4,
  });
  const bounds = _getBounds(
    clearanceInput,
    tallSource,
    "workpieces.applicationLabel",
  );
  assert.ok(
    bounds.y + bounds.height < 581,
    `expected caption to cap applicationLabel bottom below 581, got ${bounds.y + bounds.height}`,
  );
  assert.equal(fixtures.report(preset, clearanceInput, compactSource).ok, true);
  const failReport = fixtures.report(preset, clearanceInput, tallSource);
  assert.equal(failReport.ok, false);
  assert.ok(
    _hasIssue(failReport, "workpieces.applicationLabel", "height-overflow"),
    JSON.stringify(failReport.issues),
  );
});

test("practice to work sample tightens fabric seam bounds and rejects wood grain contact honestly", () => {
  const cardInput = stockContracts[preset].fixtures[1].input;
  const fabricInput: Input = {
    ...cardInput,
    workpieces: { ...cardInput.workpieces, material: "fabric" },
  };
  const woodInput: Input = {
    ...cardInput,
    workpieces: { ...cardInput.workpieces, material: "wood" },
  };
  const source = fixtures.theme("inter");
  const cardBounds = _getBounds(cardInput, source, "measurements.application");
  const fabricBounds = _getBounds(
    fabricInput,
    source,
    "measurements.application",
  );
  assert.ok(
    fabricBounds.x > cardBounds.x &&
      fabricBounds.width < cardBounds.width &&
      fabricBounds.y + fabricBounds.height < cardBounds.y + cardBounds.height,
    "fabric seam and wider corner radius tighten application measurement bounds",
  );
  assert.equal(fixtures.report(preset, fabricInput, source).ok, true);
  const woodReport = fixtures.report(preset, woodInput, source);
  assert.equal(woodReport.ok, false);
  assert.ok(
    _hasIssue(woodReport, "measurements.application", "height-overflow"),
    JSON.stringify(woodReport.issues),
  );
});
