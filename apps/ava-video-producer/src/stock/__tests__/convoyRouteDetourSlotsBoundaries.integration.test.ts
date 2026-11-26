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

function _patchClearanceTheme(): VideoThemeSource {
  return fixtures.patchTheme({
    font: "inter",
    lineHeight: 2.75,
    patch: {
      other: {
        video: {
          atomic: {
            fontWeight: { selected: 700 },
            letterSpacing: { selected: 0.15 },
          },
          semantic: {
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
                value: {
                  family: "$atomic.fontFamily.selected",
                  size: "$fontSizes.3xs",
                  weight: "$atomic.fontWeight.regular",
                  lineHeight: "$lineHeights.selected",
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

test("convoy route detour enforces obstacle-free vertical text clearance between scenarioCaption and depotLabel", () => {
  const base = stockContracts[preset].fixtures[1].input;
  const themeSource = _patchClearanceTheme();
  const whitespaceInput: Input = {
    ...base,
    scenarioCaption: `${"W".repeat(47)}g`,
    locations: {
      depotLabel: "   ",
      destinationLabel: "   ",
      junctionLabel: "   ",
    },
    obstruction: { ...base.obstruction, label: "Closure" },
  };
  const collidingInput: Input = {
    ...whitespaceInput,
    locations: { ...whitespaceInput.locations, depotLabel: "É" },
  };
  const passReport = fixtures.report(preset, whitespaceInput, themeSource);
  assert.equal(passReport.ok, true, JSON.stringify(passReport.issues));
  const failReport = fixtures.report(preset, collidingInput, themeSource);
  assert.equal(failReport.ok, false);
  assert.ok(
    _hasIssue(failReport, "scenarioCaption", "height-overflow"),
    JSON.stringify(failReport.issues),
  );
  assert.ok(
    _getBounds(collidingInput, themeSource, "scenarioCaption").height <
      _getBounds(whitespaceInput, themeSource, "scenarioCaption").height,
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
