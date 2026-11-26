/** Teacher Learning Cover face, clearance, board inset, and stroke bounds. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { SocialSectorLearningFixtures as fixtures } from "./SocialSectorLearningFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextFitReport,
} from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/TeacherLearningCover/TeacherLearningCover.schema";

const preset = "teacher-learning-cover";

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

test("teacher learning cover admits JetBrains Mono and rejects Inter on obstacle-free room-to-staff clearance", () => {
  const base = stockContracts[preset].defaultInput;
  const boundaryInput: Input = {
    ...base,
    roomLabels: {
      ...base.roomLabels,
      supportSpace: `${"W".repeat(6)} ${"W".repeat(8)} ${"W".repeat(7)}g`,
    },
  };
  const monoSource = fixtures.patchDataText({
    font: "jetbrainsMono",
    lineHeight: 2.3,
    weight: 700,
    letterSpacing: 0.3,
  });
  const interSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.3,
    weight: 700,
    letterSpacing: 0.3,
  });
  assert.equal(fixtures.report(preset, boundaryInput, monoSource).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, boundaryInput, monoSource, 150);
  });
  const interReport = fixtures.report(preset, boundaryInput, interSource);
  assert.equal(interReport.ok, false);
  assert.ok(
    _hasIssue(interReport, "roomLabels.supportSpace", "height-overflow") &&
      _hasIssue(interReport, "staff.mentor.label", "height-overflow"),
    JSON.stringify(interReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, interSource, 150);
  }, /roomLabels\.supportSpace|staff\.(mentor|teacher)\.label/);
});

test("teacher learning cover tightens prompt, session, learner, and caption bounds under scaled strokes", () => {
  const input = stockContracts[preset].defaultInput;
  const baseSource = _patchStrokeScale(1);
  const heavySource = _patchStrokeScale(3);
  const promptBase = _getBounds(input, baseSource, "session.prompt");
  const promptHeavy = _getBounds(input, heavySource, "session.prompt");
  assert.ok(
    promptHeavy.width < promptBase.width &&
      promptHeavy.height < promptBase.height,
    `expected scaled MentorBoard stroke to tighten prompt: ${JSON.stringify([promptBase, promptHeavy])}`,
  );
  const learnerBase = _getBounds(input, baseSource, "learners.0.label");
  const learnerHeavy = _getBounds(input, heavySource, "learners.0.label");
  assert.ok(
    learnerHeavy.y > learnerBase.y,
    `expected scaled desk stroke to tighten learner top: ${learnerHeavy.y} vs ${learnerBase.y}`,
  );
  const sessionBase = _getBounds(input, baseSource, "session.label");
  const sessionHeavy = _getBounds(input, heavySource, "session.label");
  assert.ok(
    sessionHeavy.y > sessionBase.y,
    `expected scaled board bottom stroke to tighten session top: ${sessionHeavy.y} vs ${sessionBase.y}`,
  );
});

test("teacher learning cover declares all three phase heading states in envelopeTexts", () => {
  const input = stockContracts[preset].defaultInput;
  const phaseSlot = fixtures
    .slots(preset, input, fixtures.theme())
    .find((candidate) => {
      return candidate.slotId === "phaseLabels";
    });
  assert.deepEqual(phaseSlot?.envelopeTexts, [
    input.phaseLabels.cover,
    input.phaseLabels.support,
    input.phaseLabels.return,
  ]);
});
