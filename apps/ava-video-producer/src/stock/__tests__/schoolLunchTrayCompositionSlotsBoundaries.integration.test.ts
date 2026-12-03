/** School Lunch Tray Composition face, toggle, corner, and clearance bounds. */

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
import type { Input } from "../presets/SchoolLunchTrayComposition/SchoolLunchTrayComposition.schema";

const preset = "school-lunch-tray-composition";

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

function _patchStrokeAndCorner(
  strokeScale: number,
  cornerScale: number,
): VideoThemeSource {
  return fixtures.patchTheme({
    font: "inter",
    patch: {
      other: {
        video: {
          atomic: {
            multiplier: { stroke: strokeScale, corner: cornerScale },
          },
          semantic: {
            stroke: { scale: "$atomic.multiplier.stroke" },
            corner: { scale: "$atomic.multiplier.corner" },
          },
        },
      },
    },
  });
}

test("school lunch admits JetBrains Mono and rejects Inter on the same compartment height boundary", () => {
  const base = stockContracts[preset].defaultInput;
  const boundaryInput: Input = {
    ...base,
    plannedComponents: [
      { ...base.plannedComponents[0], label: `${"W".repeat(18)}g` },
      ...base.plannedComponents.slice(1),
    ],
  };
  const monoSource = fixtures.patchDataText({
    font: "jetbrainsMono",
    lineHeight: 1.9,
    weight: 700,
    letterSpacing: 0.2,
  });
  const interSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 1.9,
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
    _hasIssue(failReport, "trays.0.compartments.0.label", "height-overflow"),
    JSON.stringify(failReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, interSource, 150);
  }, /trays\.0\.compartments\.0\.label/);
});

test("school lunch admits the same long component label when showComponentNames switches compartments to indices", () => {
  const base = stockContracts[preset].defaultInput;
  const tallTheme = fixtures.patchDataText({
    font: "inter",
    lineHeight: 1.75,
    weight: 700,
    letterSpacing: 0.2,
  });
  const namedInput: Input = {
    ...base,
    plannedComponents: [
      { ...base.plannedComponents[0], label: "WWWW WWWW WWWW WWWW" },
      ...base.plannedComponents.slice(1),
    ],
  };
  const indexedInput: Input = { ...namedInput, showComponentNames: false };
  const namedReport = fixtures.report(preset, namedInput, tallTheme);
  assert.equal(namedReport.ok, false);
  assert.ok(
    _hasIssue(namedReport, "trays.0.compartments.0.label", "height-overflow"),
    JSON.stringify(namedReport.issues),
  );
  const indexedReport = fixtures.report(preset, indexedInput, tallTheme);
  assert.equal(indexedReport.ok, true, JSON.stringify(indexedReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, indexedInput, tallTheme, 150);
  });
});

test("school lunch tightens missing compartment bounds under scaled stroke and corner tokens", () => {
  const base = stockContracts[preset].defaultInput;
  const sharpSource = _patchStrokeAndCorner(1, 0);
  const heavySource = _patchStrokeAndCorner(3, 3);
  const missingSharp = _getBounds(
    base,
    sharpSource,
    "trays.3.compartments.2.label",
  );
  const missingHeavy = _getBounds(
    base,
    heavySource,
    "trays.3.compartments.2.label",
  );
  assert.ok(
    missingHeavy.x > missingSharp.x &&
      missingHeavy.y > missingSharp.y &&
      missingHeavy.width < missingSharp.width &&
      missingHeavy.height < missingSharp.height,
    JSON.stringify({ missingSharp, missingHeavy }),
  );
  const learnerSharp = _getBounds(base, sharpSource, "learners.0.label");
  const learnerHeavy = _getBounds(base, heavySource, "learners.0.label");
  assert.ok(
    learnerHeavy.y + learnerHeavy.height < learnerSharp.y + learnerSharp.height,
    JSON.stringify({ learnerSharp, learnerHeavy }),
  );
});

test("school lunch enforces obstacle-free vertical clearance between tally matchesPlan and caption", () => {
  const base = stockContracts[preset].defaultInput;
  const tallSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.0,
    weight: 700,
    letterSpacing: 0.2,
  });
  const shared: Input = {
    ...base,
    labels: {
      ...base.labels,
      matchesPlan: "WWWWWWWWW WWWWWWWWW WWWWWW",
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
    _hasIssue(failReport, "labels.matchesPlan", "height-overflow") &&
      _hasIssue(failReport, "caption", "height-overflow"),
    JSON.stringify(failReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, shared, tallSource, 150);
  }, /labels\.matchesPlan|caption/);
});

test("school lunch clamps collapsed post-clearance bounds without invalid-input issues", () => {
  const denseInput = stockContracts[preset].fixtures[2].input;
  const report = fixtures.report(preset, denseInput, fixtures.extremeTheme());
  assert.equal(report.ok, false);
  assert.equal(
    report.issues.filter(propEq("reason", "invalid-input")).length,
    0,
    JSON.stringify(report.issues),
  );
});
