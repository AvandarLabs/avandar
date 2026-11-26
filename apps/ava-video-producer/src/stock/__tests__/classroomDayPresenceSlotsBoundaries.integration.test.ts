/** Classroom Day Presence impression, text-clearance, and extreme bounds. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { ChosenClassroomClusterColdChainFixtures as fixtures } from "./ChosenClassroomClusterColdChainFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/ClassroomDayPresence/ClassroomDayPresence.schema";

const preset = "classroom-day-presence";

function _hasIssue(
  report: TextFitReport,
  slotId: string,
  reason: string,
): boolean {
  return report.issues.some((issue) => {
    return issue.slotId === slotId && issue.reason === reason;
  });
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

test("classroom day presence catches 3-line learner label hitting impressions and admits mono or hidden impressions", () => {
  const base = stockContracts[preset].defaultInput;
  const tallLearnerInput: Input = {
    ...base,
    learners: [
      { id: "a", label: "WWWWW WWWWW Wggg" },
      ...base.learners.slice(1),
    ],
  };
  const hiddenImpressionsInput: Input = {
    ...tallLearnerInput,
    showDayImpressions: false,
  };
  const inter = fixtures.patchDataText({
    font: "inter",
    weight: 700,
    lineHeight: 1.6,
    letterSpacing: 0.35,
  });
  const mono = fixtures.patchDataText({
    font: "jetbrainsMono",
    weight: 700,
    lineHeight: 1.6,
    letterSpacing: 0.35,
  });

  const failReport = fixtures.report(preset, tallLearnerInput, inter);
  assert.equal(failReport.ok, false);
  assert.ok(
    _hasIssue(failReport, "learners.0.label", "height-overflow"),
    JSON.stringify(failReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, tallLearnerInput, inter, 24);
  }, /learners\.0\.label/);

  assert.equal(fixtures.report(preset, hiddenImpressionsInput, inter).ok, true);
  assert.equal(fixtures.report(preset, tallLearnerInput, mono).ok, true);
});

test("classroom day presence enforces obstacle-free vertical clearance between roster label and total", () => {
  const base = stockContracts[preset].defaultInput;
  const wrappedRosterInput: Input = {
    ...base,
    labels: { ...base.labels, roster: "WWWWWWW WWWWWWW gg" },
  };
  const passingSource = fixtures.patchDataText({
    font: "inter",
    weight: 700,
    lineHeight: 2.5,
    letterSpacing: 0.35,
  });
  const collidingSource = fixtures.patchDataText({
    font: "inter",
    weight: 700,
    lineHeight: 3.4,
    letterSpacing: 0.35,
  });

  const passReport = fixtures.report(preset, wrappedRosterInput, passingSource);
  assert.equal(passReport.ok, true, JSON.stringify(passReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, wrappedRosterInput, passingSource, 150);
  });

  const failReport = fixtures.report(
    preset,
    wrappedRosterInput,
    collidingSource,
  );
  assert.equal(failReport.ok, false);
  assert.ok(
    _hasIssue(failReport, "labels.roster", "height-overflow") &&
      _hasIssue(failReport, "totals.roster", "height-overflow"),
    JSON.stringify(failReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, wrappedRosterInput, collidingSource, 150);
  }, /labels\.roster|totals\.roster/);
});

test("classroom day presence keeps symmetric transitive clearance across a whitespace total label on the same theme", () => {
  const base = stockContracts[preset].defaultInput;
  const source = fixtures.patchDataText({
    font: "inter",
    lineHeight: 6,
    letterSpacing: 0.25,
  });
  const passingInput: Input = {
    ...base,
    showDayImpressions: false,
    labels: { ...base.labels, absent: " " },
  };
  const collidingInput: Input = {
    ...passingInput,
    learners: passingInput.learners.map((learner, index) => {
      return index === 5 ? { ...learner, label: "WWWWW WWWWWWWW g" } : learner;
    }),
  };

  const passReport = fixtures.report(preset, passingInput, source);
  assert.equal(passReport.ok, true, JSON.stringify(passReport.issues));
  const failReport = fixtures.report(preset, collidingInput, source);
  assert.equal(failReport.ok, false);
  assert.ok(
    _hasIssue(failReport, "learners.5.label", "height-overflow") &&
      _hasIssue(failReport, "totals.absent", "height-overflow"),
    JSON.stringify(failReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, collidingInput, source, 150);
  }, /learners\.5\.label|totals\.absent/);
});

test("classroom day presence clamps extreme post-clearance bounds without emitting invalid-input", () => {
  const input = stockContracts[preset].defaultInput;
  const extremeSource = _patchExtremeOverflowTheme();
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

function _createHorseshoeInput(
  learnerCount: number,
  leftIndex: number,
  rightIndex: number,
  hasCollision: boolean,
): Input {
  const base = stockContracts[preset].fixtures[1].input;
  const learners = Array.from({ length: learnerCount }, (_unused, index) => {
    const label = !hasCollision
      ? `L${index}`
      : index === leftIndex
        ? "WWWWWWWWWW WWWWW"
        : index === rightIndex
          ? "WWWW"
          : " ";
    return { id: `learner-${index}`, label };
  });
  return {
    ...base,
    deskLayout: "horseshoe",
    showDayImpressions: false,
    learners,
    days: base.days.map((day) => {
      return {
        ...day,
        records: learners.map((learner) => {
          return { learnerId: learner.id, state: "present" as const };
        }),
      };
    }),
  };
}

function _patchHeavyDataStrokeTheme(): VideoThemeSource {
  return fixtures.patchTheme({
    font: "inter",
    lineHeight: 8,
    patch: {
      lineHeights: { selected: "8" },
      other: {
        video: {
          atomic: {
            strokeWidth: { heavy: 12 },
            letterSpacing: { slight: 0.05 },
          },
          semantic: {
            text: {
              graphic: {
                data: {
                  family: "$atomic.fontFamily.selected",
                  size: "$fontSizes.3xs",
                  weight: "$atomic.fontWeight.bold",
                  lineHeight: "$lineHeights.selected",
                  letterSpacing: "$atomic.letterSpacing.slight",
                  stroke: "$atomic.strokeWidth.heavy",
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

test("classroom day presence enforces symmetric diagonal horseshoe clearance on 8- and 4-learner layouts", () => {
  const strokedTheme = _patchHeavyDataStrokeTheme();
  [
    { count: 8, left: 1, right: 2 },
    { count: 4, left: 0, right: 1 },
  ].forEach(({ count, left, right }) => {
    const passing = _createHorseshoeInput(count, left, right, false);
    const colliding = _createHorseshoeInput(count, left, right, true);
    assert.equal(fixtures.report(preset, passing, strokedTheme).ok, true);
    const failReport = fixtures.report(preset, colliding, strokedTheme);
    assert.equal(failReport.ok, false);
    assert.ok(
      failReport.issues.some((issue) => {
        return issue.slotId === `learners.${left}.label`;
      }) &&
        failReport.issues.some((issue) => {
          return issue.slotId === `learners.${right}.label`;
        }),
      JSON.stringify(failReport.issues),
    );
    assert.throws(
      () => {
        return fixtures.render(preset, colliding, strokedTheme, 24);
      },
      new RegExp(`learners\\.(${left}|${right})\\.label`),
    );
  });
});
