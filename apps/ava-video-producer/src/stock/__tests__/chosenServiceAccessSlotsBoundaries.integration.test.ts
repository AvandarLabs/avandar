/** Chosen Service Access symbol-top, text-clearance, and extreme bounds. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { ChosenClassroomClusterColdChainFixtures as fixtures } from "./ChosenClassroomClusterColdChainFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextFitReport,
} from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/ChosenServiceAccess/ChosenServiceAccess.schema";

const preset = "chosen-service-access";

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
              hairline: "$atomic.strokeWidth.extreme",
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

function _createWrappedParticipantInput(): Input {
  return {
    ...stockContracts[preset].defaultInput,
    showChoiceLabel: false,
    services: [
      { id: "shelter", label: "Shelter", symbol: "shelter" },
      { id: "information", label: "Info", symbol: "information" },
    ],
    labels: {
      participant: "WWWWWWWWWWWW WWWWWWWWW g",
      staff: "Team",
      choice: "Choice",
    },
    scenarioCaption: "Fictional access example",
  };
}

test("chosen service access distinguishes water Bezier top, shelter miter apex, and narrow face wrap", () => {
  const denseBase = stockContracts[preset].fixtures[2].input;
  const waterInput: Input = {
    ...denseBase,
    services: [
      { id: "0", label: "WWWWWWWW WWWWWWWWWWWWWWW g", symbol: "water" },
      { id: "1", label: "Information", symbol: "information" },
      { id: "2", label: "Shelter", symbol: "shelter" },
    ],
    labels: { participant: "Participant", staff: "Staff", choice: "Choice" },
    scenarioCaption: "Fictional access example",
  };
  const shelterInput: Input = {
    ...waterInput,
    services: [
      { ...waterInput.services[0], symbol: "shelter" },
      ...waterInput.services.slice(1),
    ],
  };
  const figtree = fixtures.theme("figtreeStudio");
  const mono = fixtures.theme("jetbrainsMono");

  const waterBounds = _getBounds(waterInput, figtree, "services.0.label");
  const shelterBounds = _getBounds(shelterInput, figtree, "services.0.label");
  assert.ok(
    waterBounds.y + waterBounds.height < 162.8 &&
      shelterBounds.y + shelterBounds.height > 167.2,
    `water=${waterBounds.y + waterBounds.height} shelter=${shelterBounds.y + shelterBounds.height}`,
  );
  const waterReport = fixtures.report(preset, waterInput, figtree);
  assert.equal(waterReport.ok, false);
  assert.ok(_hasIssue(waterReport, "services.0.label", "height-overflow"));
  assert.throws(() => {
    return fixtures.render(preset, waterInput, figtree, 150);
  }, /services\.0\.label/);
  assert.equal(fixtures.report(preset, shelterInput, figtree).ok, true);
  assert.equal(fixtures.report(preset, waterInput, mono).ok, true);
});

test("chosen service access enforces obstacle-free vertical clearance between participant label and caption", () => {
  const input = _createWrappedParticipantInput();
  const passingSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.6,
    letterSpacing: 0.3,
  });
  const collidingSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 3.2,
    letterSpacing: 0.3,
  });

  const passReport = fixtures.report(preset, input, passingSource);
  assert.equal(passReport.ok, true, JSON.stringify(passReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, passingSource, 150);
  });

  const failReport = fixtures.report(preset, input, collidingSource);
  assert.equal(failReport.ok, false);
  assert.ok(
    _hasIssue(failReport, "labels.participant", "height-overflow") &&
      _hasIssue(failReport, "scenarioCaption", "height-overflow"),
    JSON.stringify(failReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, input, collidingSource, 150);
  }, /labels\.participant|scenarioCaption/);
});

test("chosen service access clears exposed choice label against service symbols when intervening service labels are whitespace", () => {
  const base = stockContracts[preset].defaultInput;
  const blankServices = base.services.map((service) => {
    return { ...service, label: " " };
  });
  const source = fixtures.patchDataText({
    font: "inter",
    weight: 700,
    lineHeight: 4.3,
    letterSpacing: 0.4,
  });
  const passingInput: Input = {
    ...base,
    services: blankServices,
    labels: { ...base.labels, choice: "Choice" },
  };
  const collidingInput: Input = {
    ...passingInput,
    labels: {
      ...base.labels,
      choice: "WWWWWWWW WWWWWWW WWWWWgg",
    },
  };

  assert.equal(fixtures.report(preset, passingInput, source).ok, true);
  const failReport = fixtures.report(preset, collidingInput, source);
  assert.equal(failReport.ok, false);
  assert.ok(
    _hasIssue(failReport, "labels.choice", "height-overflow"),
    JSON.stringify(failReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, collidingInput, source, 150);
  }, /labels\.choice/);
});

test("chosen service access clamps extreme post-clearance bounds without emitting invalid-input", () => {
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
  assert.deepEqual(
    report.issues.filter((issue) => {
      return issue.reason === "invalid-input";
    }),
    [],
  );
});
