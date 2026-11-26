/** Returning Learner Worktable slot inventory and shipped fixture outcomes. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { SocialSectorLearningFixtures as fixtures } from "./SocialSectorLearningFixtures";

const preset = "returning-learner-worktable";

test("returning learner worktable declares heading, moving portfolio, teacher, activity, and footer slots", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  assert.deepEqual(
    fixtures.slots(preset, defaultInput, fixtures.theme()).map((slot) => {
      return slot.slotId;
    }),
    [
      "periodLabels",
      "activityLabels.retained",
      "priorWork.0.number",
      "priorWork.0.label",
      "priorWork.1.number",
      "priorWork.1.label",
      "people.learner",
      "priorWork.0.sampleNumber",
      "priorWork.1.sampleNumber",
      "people.teacher",
      "returnActivities.0.paperNumber",
      "returnActivities.1.paperNumber",
      "returnActivities.0.number",
      "returnActivities.0.label",
      "returnActivities.0.kindLabel",
      "returnActivities.1.number",
      "returnActivities.1.label",
      "returnActivities.1.kindLabel",
      "caption",
    ],
  );
});

test("returning learner worktable admits every shipped Latin fixture across Classic and curated faces", () => {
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
        [0, 24, 64, 96, 150, 179].forEach((frame) => {
          assert.doesNotThrow(() => {
            return fixtures.render(preset, fixture.input, source, frame);
          });
        });
      },
    );
  });
});

test("returning learner worktable classifies the legacy-only CJK dense fixture honestly across faces", () => {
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
