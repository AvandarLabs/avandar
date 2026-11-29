/** Classroom Access face, large-print board, corner, and clearance bounds. */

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
import type { Input } from "../presets/ClassroomAccessRearrangement/ClassroomAccessRearrangement.schema";

const preset = "classroom-access-rearrangement";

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

test("classroom access admits JetBrains Mono and rejects Inter on large-print board height", () => {
  const base = stockContracts[preset].defaultInput;
  const boundaryInput: Input = {
    ...base,
    activity: { ...base.activity, boardText: `${"W".repeat(32)}g` },
  };
  const monoSource = fixtures.patchDataText({
    font: "jetbrainsMono",
    lineHeight: 2.5,
    weight: 700,
    letterSpacing: 0.2,
  });
  const interSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.5,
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
    _hasIssue(failReport, "activity.boardText.after", "height-overflow"),
    JSON.stringify(failReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, interSource, 150);
  }, /activity\.boardText\.after/);
});

test("classroom access admits the same long board text when large-print-board adaptation is absent", () => {
  const base = stockContracts[preset].defaultInput;
  const tallTheme = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.5,
    weight: 700,
    letterSpacing: 0.2,
  });
  const withBoardInput: Input = {
    ...base,
    activity: { ...base.activity, boardText: `${"W".repeat(32)}g` },
  };
  const withoutBoardInput: Input = {
    ...withBoardInput,
    adaptations: base.adaptations.filter((item) => {
      return item.kind !== "large-print-board";
    }),
  };
  assert.equal(fixtures.report(preset, withBoardInput, tallTheme).ok, false);
  const passReport = fixtures.report(preset, withoutBoardInput, tallTheme);
  assert.equal(passReport.ok, true, JSON.stringify(passReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, withoutBoardInput, tallTheme, 150);
  });
});

test("classroom access tightens board bounds under scaled stroke and corner tokens and clears rotated table", () => {
  const base = stockContracts[preset].defaultInput;
  const sharpSource = _patchStrokeAndCorner(1, 0);
  const heavySource = _patchStrokeAndCorner(3, 3);
  const boardSharp = _getBounds(base, sharpSource, "activity.boardText.after");
  const boardHeavy = _getBounds(base, heavySource, "activity.boardText.after");
  assert.ok(
    boardHeavy.x > boardSharp.x &&
      boardHeavy.y > boardSharp.y &&
      boardHeavy.width < boardSharp.width &&
      boardHeavy.height < boardSharp.height,
    JSON.stringify({ boardSharp, boardHeavy }),
  );
  const sixLearnersRotatedTable: Input = {
    ...base,
    learners: [
      ...base.learners,
      { id: "e", label: "Learner E", movementIcon: "walking" },
      { id: "f", label: "Learner F", movementIcon: "wheeled" },
    ],
    adaptations: [base.adaptations[0]],
  };
  const rotatedReport = fixtures.report(
    preset,
    sixLearnersRotatedTable,
    fixtures.theme("inter"),
  );
  assert.equal(rotatedReport.ok, true, JSON.stringify(rotatedReport.issues));
});

test("classroom access enforces obstacle-free vertical clearance between adaptation labels and caption", () => {
  const base = stockContracts[preset].defaultInput;
  const tallSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.2,
    weight: 700,
    letterSpacing: 0.2,
  });
  const shared: Input = {
    ...base,
    adaptations: [
      { ...base.adaptations[0], label: "WWWWWWWWWW WWWWWWWWWW WWWWWW" },
      ...base.adaptations.slice(1),
    ],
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
    _hasIssue(failReport, "adaptations.0.label", "height-overflow") &&
      _hasIssue(failReport, "caption", "height-overflow"),
    JSON.stringify(failReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, shared, tallSource, 150);
  }, /adaptations\.0\.label|caption/);
});

test("classroom access clamps collapsed post-clearance bounds without invalid-input issues", () => {
  const denseInput = stockContracts[preset].fixtures[2].input;
  const report = fixtures.report(preset, denseInput, fixtures.extremeTheme());
  assert.equal(report.ok, false);
  assert.equal(
    report.issues.filter(propEq("reason", "invalid-input")).length,
    0,
    JSON.stringify(report.issues),
  );
});
