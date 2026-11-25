/** Recurring Leak Prevention face, stroke, and clearance boundaries. */
import assert from "node:assert/strict";
import test from "node:test";
import { inputSchema } from "../presets/RecurringLeakPrevention/RecurringLeakPrevention.schema";
import { stockContracts } from "../registry/stockContracts";
import { PluginTransferSnapshotLeakFixtures as fixtures } from "./PluginTransferSnapshotLeakFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { Input } from "../presets/RecurringLeakPrevention/RecurringLeakPrevention.schema";

const preset = "recurring-leak-prevention";

test("recurring leak prevention admits JetBrains Mono and rejects Inter on the same observation face boundary", () => {
  const boundaryInput: Input = inputSchema.parse({
    ...stockContracts[preset].defaultInput,
    labels: {
      ...stockContracts[preset].defaultInput.labels,
      stopped: "WWWWWW WWWWWW WWWWWW WWWWWW",
    },
  });
  const monoTheme = fixtures.patchDataText({
    font: "jetbrainsMono",
    weight: 700,
    letterSpacing: 0.4,
  });
  const monoReport = fixtures.report(preset, boundaryInput, monoTheme);
  assert.equal(monoReport.ok, true, JSON.stringify(monoReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, boundaryInput, monoTheme, 130);
  });

  const interTheme = fixtures.patchDataText({
    font: "inter",
    weight: 700,
    letterSpacing: 0.4,
  });
  const interReport = fixtures.report(preset, boundaryInput, interTheme);
  assert.equal(interReport.ok, false);
  assert.ok(
    interReport.issues.some((issue) => {
      return (
        issue.slotId === "labels.stopped" && issue.reason === "line-overflow"
      );
    }),
    JSON.stringify(interReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, interTheme, 130);
  });
});

test("recurring leak prevention detects catch-tray heavy-stroke overlap with workerLabel", () => {
  const input = stockContracts[preset].defaultInput;
  const controlTheme = fixtures.patchTheme({
    font: "figtreeStudio",
    patch: {
      other: {
        video: {
          atomic: {
            strokeWidth: { standard: 2 },
            multiplier: { unit: 1 },
          },
          semantic: {
            stroke: {
              emphasis: "$atomic.strokeWidth.standard",
              scale: "$atomic.multiplier.unit",
            },
          },
        },
      },
    },
  });
  const controlReport = fixtures.report(preset, input, controlTheme);
  assert.equal(controlReport.ok, true, JSON.stringify(controlReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, controlTheme, 50);
  });

  const thickTrayTheme = fixtures.patchTheme({
    font: "figtreeStudio",
    patch: {
      other: {
        video: {
          atomic: {
            strokeWidth: { heavyTray: 12 },
            multiplier: { double: 2 },
          },
          semantic: {
            stroke: {
              emphasis: "$atomic.strokeWidth.heavyTray",
              scale: "$atomic.multiplier.double",
            },
          },
        },
      },
    },
  });
  const thickReport = fixtures.report(preset, input, thickTrayTheme);
  assert.equal(thickReport.ok, false);
  assert.ok(
    thickReport.issues.some((issue) => {
      return (
        issue.slotId === "workerLabel" && issue.reason === "height-overflow"
      );
    }),
    JSON.stringify(thickReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, input, thickTrayTheme, 50);
  });
});

function _createJointStrokeTheme(
  heavy: number,
  scale: number,
): VideoThemeSource {
  return fixtures.patchTheme({
    font: "inter",
    lineHeight: 2.3,
    patch: {
      other: {
        video: {
          atomic: {
            letterSpacing: { wide: 0.35 },
            strokeWidth: { selectedHeavy: heavy },
            multiplier: { selectedScale: scale },
          },
          semantic: {
            stroke: {
              heavy: "$atomic.strokeWidth.selectedHeavy",
              scale: "$atomic.multiplier.selectedScale",
            },
            text: {
              graphic: {
                data: {
                  family: "$atomic.fontFamily.selected",
                  size: "$fontSizes.3xs",
                  weight: "$atomic.fontWeight.regular",
                  lineHeight: "$lineHeights.selected",
                  letterSpacing: "$atomic.letterSpacing.wide",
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

test("recurring leak prevention detects heavy joint-repair stroke overlap with wrapped fixtureLabel", () => {
  const wrappedFixtureInput: Input = inputSchema.parse({
    ...stockContracts[preset].defaultInput,
    fixtureLabel: "WWWWWWWWW WWWWWWWWW WWWWWWWW",
    repair: { label: "Tighten the joint", gesture: "tighten" },
    showPhaseCaptions: false,
  });
  const controlTheme = _createJointStrokeTheme(3, 1);
  const controlReport = fixtures.report(
    preset,
    wrappedFixtureInput,
    controlTheme,
  );
  assert.equal(controlReport.ok, true, JSON.stringify(controlReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, wrappedFixtureInput, controlTheme, 90);
  });

  const thickJointTheme = _createJointStrokeTheme(12, 3);
  const thickReport = fixtures.report(
    preset,
    wrappedFixtureInput,
    thickJointTheme,
  );
  assert.equal(thickReport.ok, false);
  assert.ok(
    thickReport.issues.some((issue) => {
      return (
        issue.slotId === "fixtureLabel" && issue.reason === "height-overflow"
      );
    }),
    JSON.stringify(thickReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, wrappedFixtureInput, thickJointTheme, 90);
  });
});

test("recurring leak prevention enforces obstacle-free vertical clearance between observation and example footer", () => {
  const wrappedObservationInput: Input = inputSchema.parse({
    ...stockContracts[preset].defaultInput,
    showPhaseCaptions: true,
    labels: {
      ...stockContracts[preset].defaultInput.labels,
      stopped: "WWWWWWWWW WWWWWWWWW WWWWWWWW",
    },
  });
  const controlTheme = fixtures.patchDataText({
    font: "figtreeStudio",
    lineHeight: 1.4,
    letterSpacing: 0.35,
  });
  const controlReport = fixtures.report(
    preset,
    wrappedObservationInput,
    controlTheme,
  );
  assert.equal(controlReport.ok, true, JSON.stringify(controlReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, wrappedObservationInput, controlTheme, 130);
  });

  const collidingTheme = fixtures.patchDataText({
    font: "figtreeStudio",
    lineHeight: 2.4,
    letterSpacing: 0.35,
  });
  const collidingReport = fixtures.report(
    preset,
    wrappedObservationInput,
    collidingTheme,
  );
  assert.equal(collidingReport.ok, false);
  assert.ok(
    collidingReport.issues.some((issue) => {
      return (
        issue.reason === "height-overflow" &&
        (issue.slotId === "labels.stopped" || issue.slotId === "labels.example")
      );
    }),
    JSON.stringify(collidingReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(
      preset,
      wrappedObservationInput,
      collidingTheme,
      130,
    );
  });
});
