/** Shared Experiment slot inventory and shipped fixture outcomes. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { LunchExperimentClassroomMarketFixtures as fixtures } from "./LunchExperimentClassroomMarketFixtures";

const preset = "shared-experiment-predictions";

test("shared experiment declares headings, track, lanes, flags, and conditional readouts", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  assert.deepEqual(
    fixtures.slots(preset, defaultInput, fixtures.theme()).map((slot) => {
      return slot.slotId;
    }),
    [
      "labels.experiment",
      "labels.prediction",
      "labels.observation",
      "observation.value",
      "labels.origin",
      "track.range",
      "caption",
      "learners.0.label",
      "learners.0.index",
      "learners.0.value",
      "learners.1.label",
      "learners.1.index",
      "learners.1.value",
      "learners.2.label",
      "learners.2.index",
      "learners.2.value",
      "learners.0.flag",
      "learners.1.flag",
      "learners.2.flag",
    ],
  );

  const changedInput = stockContracts[preset].fixtures[3].input;
  const changedIds = fixtures
    .slots(preset, changedInput, fixtures.theme())
    .map((slot) => {
      return slot.slotId;
    });
  assert.ok(!changedIds.includes("learners.0.value"));
  assert.ok(changedIds.includes("learners.0.difference"));
  assert.equal(changedIds.length, 19);
  [fixtures.classic(), fixtures.theme("figtreeStudio")].forEach((source) => {
    const markup = fixtures.render(preset, changedInput, source, 150);
    assert.ok(!markup.includes('data-text-slot="learners.0.value"'));
  });
});

test("shared experiment classifies shipped fixtures honestly across Classic and curated faces", () => {
  const curatedFaces = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
  stockContracts[preset].fixtures.forEach((fixture) => {
    const classic = fixtures.classic();
    assert.equal(fixtures.report(preset, fixture.input, classic).ok, true);
    [0, 42, 70, 92, 108, 150, 179].forEach((frame) => {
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
      [0, 42, 70, 92, 108, 150, 179].forEach((frame) => {
        assert.doesNotThrow(() => {
          return fixtures.render(preset, fixture.input, source, frame);
        });
      });
    });
  });
});
