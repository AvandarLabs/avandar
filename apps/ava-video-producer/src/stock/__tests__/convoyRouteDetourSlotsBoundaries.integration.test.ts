/** Convoy Route Detour face, text clearance, depot roof, and route bounds. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { HandoverConvoyPracticeSatchelFixtures as fixtures } from "./HandoverConvoyPracticeSatchelFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextFitReport,
} from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/ConvoyRouteDetour/ConvoyRouteDetour.schema";

const preset = "convoy-route-detour";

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

test("convoy route detour admits JetBrains Mono and rejects Inter when scenarioCaption hits the location index rail", () => {
  const base = stockContracts[preset].fixtures[1].input;
  const boundaryInput: Input = {
    ...base,
    scenarioCaption: `${"W".repeat(47)}g`,
    obstruction: { ...base.obstruction, label: "Closure" },
  };
  const monoSource = fixtures.patchDataText({
    font: "jetbrainsMono",
    lineHeight: 2.8,
    weight: 700,
    letterSpacing: 0.15,
  });
  const interSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.8,
    weight: 700,
    letterSpacing: 0.15,
  });
  assert.equal(fixtures.report(preset, boundaryInput, monoSource).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, boundaryInput, monoSource, 150);
  });
  const interReport = fixtures.report(preset, boundaryInput, interSource);
  assert.equal(interReport.ok, false);
  assert.ok(
    _hasIssue(interReport, "scenarioCaption", "height-overflow"),
    JSON.stringify(interReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, interSource, 150);
  }, /scenarioCaption/);
});

test("convoy route detour enforces obstacle-free vertical text clearance between scenarioCaption and top index rail", () => {
  const base = stockContracts[preset].fixtures[1].input;
  const captionInput: Input = {
    ...base,
    scenarioCaption: `${"W".repeat(47)}g`,
    obstruction: { ...base.obstruction, label: "Closure" },
  };
  const compactSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 1.5,
    weight: 700,
    letterSpacing: 0.15,
  });
  const tallSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.8,
    weight: 700,
    letterSpacing: 0.15,
  });
  const bounds = _getBounds(captionInput, tallSource, "scenarioCaption");
  assert.ok(
    bounds.y + bounds.height < 86,
    `expected top index rail to cap scenarioCaption bottom below 86, got ${bounds.y + bounds.height}`,
  );
  assert.equal(fixtures.report(preset, captionInput, compactSource).ok, true);
  const failReport = fixtures.report(preset, captionInput, tallSource);
  assert.equal(failReport.ok, false);
  assert.ok(
    _hasIssue(failReport, "scenarioCaption", "height-overflow"),
    JSON.stringify(failReport.issues),
  );
});

function _withRaisedDepot(base: Readonly<Input>, depotLabel: string): Input {
  return {
    ...base,
    locations: { ...base.locations, depotLabel },
    routes: [
      {
        ...base.routes[0],
        points: [
          { x: 0.1, y: 0.1 },
          { x: 0.35, y: 0.5 },
          { x: 0.7, y: 0.5 },
          { x: 0.9, y: 0.5 },
        ],
      },
      {
        ...base.routes[1],
        points: [
          { x: 0.1, y: 0.1 },
          { x: 0.35, y: 0.5 },
          { x: 0.4, y: 0.25 },
          { x: 0.75, y: 0.25 },
          { x: 0.9, y: 0.5 },
        ],
      },
    ],
  };
}

test("convoy route detour tightens depotLabel against a raised depot roof and admits it when the depot sits lower", () => {
  const base = stockContracts[preset].fixtures[1].input;
  const tallDepotLabel = "WWWWWWWW WWWWWWWW WWWWWg";
  const raisedInput = _withRaisedDepot(base, tallDepotLabel);
  const lowerInput: Input = {
    ...base,
    locations: { ...base.locations, depotLabel: tallDepotLabel },
  };
  const tallTheme = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.0,
    weight: 700,
    letterSpacing: 0.25,
  });
  const raisedReport = fixtures.report(preset, raisedInput, tallTheme);
  assert.equal(raisedReport.ok, false);
  assert.ok(
    _hasIssue(raisedReport, "locations.depotLabel", "height-overflow"),
    JSON.stringify(raisedReport.issues),
  );
  const lowerReport = fixtures.report(preset, lowerInput, tallTheme);
  assert.equal(lowerReport.ok, true, JSON.stringify(lowerReport.issues));
});
