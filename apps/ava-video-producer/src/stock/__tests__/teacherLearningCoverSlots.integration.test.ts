/** Teacher Learning Cover slot inventory and shipped fixture outcomes. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { SocialSectorLearningFixtures as fixtures } from "./SocialSectorLearningFixtures";

const preset = "teacher-learning-cover";

test("teacher learning cover declares room, staff, learner, board, phase, and caption slots", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  assert.deepEqual(
    fixtures.slots(preset, defaultInput, fixtures.theme()).map((slot) => {
      return slot.slotId;
    }),
    [
      "roomLabels.classroom",
      "roomLabels.supportSpace",
      "staff.teacher.label",
      "staff.cover.label",
      "staff.mentor.label",
      "learners.0.label",
      "learners.1.label",
      "learners.2.label",
      "learners.3.label",
      "session.prompt",
      "session.label",
      "phaseLabels",
      "caption",
    ],
  );
});

test("teacher learning cover admits every shipped Latin fixture across Classic and curated faces", () => {
  const latinFixtures = stockContracts[preset].fixtures.filter((fixture) => {
    return fixture.id !== "dense";
  });
  latinFixtures.forEach((fixture) => {
    (["arial", "figtreeStudio", "inter", "jetbrainsMono"] as const).forEach(
      (font) => {
        const source = fixtures.theme(font);
        const report = fixtures.report(preset, fixture.input, source);
        assert.equal(
          report.ok,
          true,
          `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
        );
        [0, 36, 80, 114, 150, 179].forEach((frame) => {
          assert.doesNotThrow(() => {
            return fixtures.render(preset, fixture.input, source, frame);
          });
        });
      },
    );
  });
});

test("teacher learning cover classifies the legacy-only CJK dense fixture honestly across faces", () => {
  const denseFixture = stockContracts[preset].fixtures.find((fixture) => {
    return fixture.id === "dense";
  });
  assert.ok(denseFixture);
  assert.equal(
    fixtures.report(preset, denseFixture.input, fixtures.theme("arial")).ok,
    true,
  );
  (["figtreeStudio", "inter", "jetbrainsMono"] as const).forEach((font) => {
    const report = fixtures.report(
      preset,
      denseFixture.input,
      fixtures.theme(font),
    );
    assert.equal(report.ok, false);
    assert.ok(
      report.issues.some((issue) => {
        return issue.reason === "unsupported-sequence";
      }),
      `${font}:${JSON.stringify(report.issues)}`,
    );
  });
});
