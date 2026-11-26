/** Returning Learner Worktable face, clearance, trail, and stroke bounds. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { SocialSectorLearningFixtures as fixtures } from "./SocialSectorLearningFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextFitReport,
} from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/ReturningLearnerWorktable/ReturningLearnerWorktable.schema";

const preset = "returning-learner-worktable";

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

function _patchStrokeScale(scale: number): VideoThemeSource {
  return fixtures.patchTheme({
    font: "inter",
    patch: {
      other: {
        video: {
          atomic: { multiplier: { selected: scale } },
          semantic: { stroke: { scale: "$atomic.multiplier.selected" } },
        },
      },
    },
  });
}

test("returning learner worktable admits JetBrains Mono and rejects Inter on obstacle-free activity-to-kind clearance", () => {
  const base = stockContracts[preset].defaultInput;
  const boundaryInput: Input = {
    ...base,
    returnActivities: [
      {
        ...base.returnActivities[0],
        label: `${"W".repeat(11)} ${"W".repeat(11)} WWWg`,
      },
      ...base.returnActivities.slice(1),
    ],
  };
  const monoSource = fixtures.patchDataText({
    font: "jetbrainsMono",
    lineHeight: 2.2,
    weight: 700,
    letterSpacing: 0.2,
  });
  const interSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.2,
    weight: 700,
    letterSpacing: 0.2,
  });
  assert.equal(fixtures.report(preset, boundaryInput, monoSource).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, boundaryInput, monoSource, 150);
  });
  const interReport = fixtures.report(preset, boundaryInput, interSource);
  assert.equal(interReport.ok, false);
  assert.ok(
    _hasIssue(interReport, "returnActivities.0.label", "height-overflow") &&
      _hasIssue(interReport, "returnActivities.0.kindLabel", "height-overflow"),
    JSON.stringify(interReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, interSource, 150);
  }, /returnActivities\.0\.(label|kindLabel)/);
});

function _makeTallActivityInput(reviewLabel: string, newLabel: string): Input {
  const base = stockContracts[preset].defaultInput;
  return {
    ...base,
    activityLabels: {
      ...base.activityLabels,
      review: reviewLabel,
      new: newLabel,
    },
    returnActivities: [
      {
        ...base.returnActivities[0],
        label: `${"W".repeat(11)} ${"W".repeat(11)} WWWg`,
      },
      ...base.returnActivities.slice(1),
    ],
  };
}

test("returning learner worktable enforces obstacle-free vertical text clearance between activity label and kind label", () => {
  const base = stockContracts[preset].defaultInput;
  const themeSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.2,
    weight: 700,
    letterSpacing: 0.2,
  });
  const whitespaceInput = _makeTallActivityInput("   ", "   ");
  const collidingInput = _makeTallActivityInput(
    base.activityLabels.review,
    "   ",
  );
  const passReport = fixtures.report(preset, whitespaceInput, themeSource);
  assert.equal(passReport.ok, true, JSON.stringify(passReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, whitespaceInput, themeSource, 150);
  });
  const failReport = fixtures.report(preset, collidingInput, themeSource);
  assert.equal(failReport.ok, false);
  assert.ok(
    _hasIssue(failReport, "returnActivities.0.label", "height-overflow") &&
      _hasIssue(failReport, "returnActivities.0.kindLabel", "height-overflow"),
    JSON.stringify(failReport.issues),
  );
  assert.ok(
    _getBounds(collidingInput, themeSource, "returnActivities.0.label").height <
      _getBounds(whitespaceInput, themeSource, "returnActivities.0.label")
        .height,
  );
  assert.throws(() => {
    return fixtures.render(preset, collidingInput, themeSource, 150);
  }, /returnActivities\.0\.(label|kindLabel)/);
});

test("returning learner worktable tightens moving learner top when portfolio trail is shown", () => {
  const base = stockContracts[preset].defaultInput;
  const shownBounds = _getBounds(
    { ...base, showPortfolioTrail: true },
    fixtures.theme("inter"),
    "people.learner",
  );
  const hiddenBounds = _getBounds(
    { ...base, showPortfolioTrail: false },
    fixtures.theme("inter"),
    "people.learner",
  );
  assert.ok(
    shownBounds.y > hiddenBounds.y,
    `expected trail to raise learner top: ${shownBounds.y} vs ${hiddenBounds.y}`,
  );
});

test("returning learner worktable tightens learner and paper badge bounds under scaled strokes", () => {
  const input = stockContracts[preset].defaultInput;
  const baseSource = _patchStrokeScale(1);
  const heavySource = _patchStrokeScale(3);
  const learnerBase = _getBounds(input, baseSource, "people.learner");
  const learnerHeavy = _getBounds(input, heavySource, "people.learner");
  assert.ok(
    learnerHeavy.height < learnerBase.height,
    `expected scaled person stroke to tighten learner height: ${learnerHeavy.height} vs ${learnerBase.height}`,
  );
  const paperBase = _getBounds(
    input,
    baseSource,
    "returnActivities.0.paperNumber",
  );
  const paperHeavy = _getBounds(
    input,
    heavySource,
    "returnActivities.0.paperNumber",
  );
  assert.ok(
    paperHeavy.y > paperBase.y,
    `expected scaled ActivityGlyph stroke to tighten paper badge top: ${paperHeavy.y} vs ${paperBase.y}`,
  );
});

test("returning learner worktable clamps extreme-theme post-clearance bounds without invalid-input issues", () => {
  const input = stockContracts[preset].defaultInput;
  const extremeSource = fixtures.extremeTheme();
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
  assert.equal(
    report.issues.some((issue) => {
      return issue.reason === "invalid-input";
    }),
    false,
    JSON.stringify(report.issues),
  );
});

test("returning learner worktable declares all three period heading states in envelopeTexts", () => {
  const input = stockContracts[preset].defaultInput;
  const periodSlot = fixtures
    .slots(preset, input, fixtures.theme())
    .find((candidate) => {
      return candidate.slotId === "periodLabels";
    });
  assert.deepEqual(periodSlot?.envelopeTexts, [
    input.periodLabels.before,
    input.periodLabels.interruption,
    input.periodLabels.return,
  ]);
});

test("returning learner worktable rejects moving learner label colliding with ReturningTeacher head at frame 60", () => {
  const base = stockContracts[preset].defaultInput;
  const collidingLearnerInput: Input = {
    ...base,
    showPortfolioTrail: false,
    people: { ...base.people, learner: "WWWWWt WWWWWt WWWWWt" },
  };
  const source = fixtures.patchDataText({
    font: "inter",
    lineHeight: 3.55,
    weight: 700,
    letterSpacing: 0.1,
    shapeScale: 0.5,
  });
  const report = fixtures.report(preset, collidingLearnerInput, source);
  assert.equal(report.ok, false);
  assert.ok(
    _hasIssue(report, "people.learner", "height-overflow"),
    JSON.stringify(report.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, collidingLearnerInput, source, 60);
  }, /people\.learner/);
});
