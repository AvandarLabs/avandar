/** Classroom Access slot inventory and shipped fixture outcomes. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { LunchExperimentClassroomMarketFixtures as fixtures } from "./LunchExperimentClassroomMarketFixtures";

const preset = "classroom-access-rearrangement";

test("classroom access declares headings, phase labels, board states, adaptations, roster, and keys", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  assert.deepEqual(
    fixtures.slots(preset, defaultInput, fixtures.theme()).map((slot) => {
      return slot.slotId;
    }),
    [
      "activity.label",
      "phaseLabels.before",
      "phaseLabels.after",
      "activity.boardText.before",
      "activity.boardText.after",
      "adaptations.0.label",
      "adaptations.1.label",
      "adaptations.2.label",
      "roster.0.index",
      "roster.0.label",
      "roster.1.index",
      "roster.1.label",
      "roster.2.index",
      "roster.2.label",
      "roster.3.index",
      "roster.3.label",
      "caption",
      "learners.0.key",
      "learners.1.key",
      "learners.2.key",
      "learners.3.key",
    ],
  );

  const minimumInput = stockContracts[preset].fixtures[1].input;
  const minimumIds = fixtures
    .slots(preset, minimumInput, fixtures.theme())
    .map((slot) => {
      return slot.slotId;
    });
  assert.ok(minimumIds.includes("activity.boardText"));
  assert.ok(!minimumIds.includes("activity.boardText.after"));
});

test("classroom access classifies shipped fixtures honestly across Classic and curated faces", () => {
  const curatedFaces = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
  stockContracts[preset].fixtures.forEach((fixture) => {
    const classic = fixtures.theme("arial");
    assert.equal(fixtures.report(preset, fixture.input, classic).ok, true);
    [0, 36, 72, 92, 104, 150, 179].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, fixture.input, classic, frame);
      });
    });

    curatedFaces.forEach((font) => {
      const source = fixtures.theme(font);
      const report = fixtures.report(preset, fixture.input, source);
      if (fixture.id === "dense") {
        assert.equal(report.ok, false);
        assert.ok(
          report.issues.every((issue) => {
            return issue.reason === "unsupported-sequence";
          }),
          `${font}:${JSON.stringify(report.issues)}`,
        );
        assert.throws(() => {
          return fixtures.render(preset, fixture.input, source, 150);
        });
        return;
      }
      assert.equal(
        report.ok,
        true,
        `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
      );
      [0, 36, 72, 92, 104, 150, 179].forEach((frame) => {
        assert.doesNotThrow(() => {
          return fixtures.render(preset, fixture.input, source, frame);
        });
      });
    });
  });
});
