/** Shared Experiment face, track-panel, toggle, and clearance boundaries. */

import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { stockContracts } from "../registry/stockContracts";
import { LunchExperimentClassroomMarketFixtures as fixtures } from "./LunchExperimentClassroomMarketFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextFitReport,
} from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/SharedExperimentPredictions/SharedExperimentPredictions.schema";

const preset = "shared-experiment-predictions";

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

test("shared experiment admits JetBrains Mono and rejects Inter when value text hits the track panel", () => {
  const base = stockContracts[preset].defaultInput;
  const boundaryInput: Input = {
    ...base,
    track: { ...base.track, unit: "W".repeat(11) },
  };
  const monoSource = fixtures.patchDataText({
    font: "jetbrainsMono",
    lineHeight: 1.5,
    weight: 700,
    letterSpacing: 0.2,
  });
  const interSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 1.5,
    weight: 700,
    letterSpacing: 0.2,
  });
  const passReport = fixtures.report(preset, boundaryInput, monoSource);
  assert.equal(passReport.ok, true, JSON.stringify(passReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, boundaryInput, monoSource, 150);
  });
  const failReport = fixtures.report(preset, boundaryInput, interSource);
  assert.equal(failReport.ok, false);
  assert.ok(
    _hasIssue(failReport, "learners.0.value", "word-overflow"),
    JSON.stringify(failReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, interSource, 150);
  }, /learners\.0\.value/);
});

test("shared experiment admits the same wide unit when showPredictionValues hides value rows", () => {
  const base = stockContracts[preset].defaultInput;
  const interSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 1.5,
    weight: 700,
    letterSpacing: 0.2,
  });
  const shownInput: Input = {
    ...base,
    track: { ...base.track, unit: "W".repeat(11) },
  };
  const hiddenInput: Input = { ...shownInput, showPredictionValues: false };
  assert.equal(fixtures.report(preset, shownInput, interSource).ok, false);
  const hiddenReport = fixtures.report(preset, hiddenInput, interSource);
  assert.equal(hiddenReport.ok, true, JSON.stringify(hiddenReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, hiddenInput, interSource, 150);
  });
});

test("shared experiment bounds track origin top and difference readout left against track and chevron", () => {
  const withDiff: Input = {
    ...stockContracts[preset].defaultInput,
    showDistanceDifferences: true,
  };
  const source = fixtures.theme("inter");
  const originBounds = _getBounds(withDiff, source, "labels.origin");
  assert.ok(
    Math.abs(originBounds.y - 520.5) < 1e-6,
    `expected origin top 520.5 against track panel, got ${originBounds.y}`,
  );
  const diffBounds = _getBounds(withDiff, source, "learners.0.difference");
  assert.ok(
    diffBounds.x >= 204 + 0.5 / Math.SQRT1_2 - 1e-6 &&
      Math.abs(diffBounds.x + diffBounds.width - 389.5) < 1e-6,
    JSON.stringify(diffBounds),
  );
});

test("shared experiment enforces obstacle-free vertical clearance between track origin and caption", () => {
  const base = stockContracts[preset].defaultInput;
  const tallSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.0,
    weight: 700,
    letterSpacing: 0.25,
  });
  const shared: Input = {
    ...base,
    labels: {
      ...base.labels,
      origin: "WWWWWWWW WWWWWWW WWWWWWW",
    },
  };
  const controlInput: Input = { ...shared, caption: " " };
  const passReport = fixtures.report(preset, controlInput, tallSource);
  assert.equal(passReport.ok, true, JSON.stringify(passReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, controlInput, tallSource, 150);
  });
  const failReport = fixtures.report(preset, shared, tallSource);
  assert.equal(failReport.ok, false);
  assert.ok(
    _hasIssue(failReport, "labels.origin", "height-overflow") &&
      _hasIssue(failReport, "caption", "height-overflow"),
    JSON.stringify(failReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, shared, tallSource, 150);
  }, /labels\.origin|caption/);
});

test("shared experiment clamps collapsed post-clearance bounds without invalid-input issues", () => {
  const denseInput = stockContracts[preset].fixtures[2].input;
  const report = fixtures.report(preset, denseInput, fixtures.extremeTheme());
  assert.equal(report.ok, false);
  assert.equal(
    report.issues.filter(propEq("reason", "invalid-input")).length,
    0,
    JSON.stringify(report.issues),
  );
});
