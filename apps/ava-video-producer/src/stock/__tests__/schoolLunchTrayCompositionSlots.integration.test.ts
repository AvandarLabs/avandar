/** School Lunch slot inventory and shipped fixture outcomes. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { LunchExperimentClassroomMarketFixtures as fixtures } from "./LunchExperimentClassroomMarketFixtures";

const preset = "school-lunch-tray-composition";

test("school lunch declares plan, legend, learners, compartments, tally, and caption slots", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  const defaultIds = fixtures
    .slots(preset, defaultInput, fixtures.theme())
    .map((slot) => {
      return slot.slotId;
    });
  assert.deepEqual(defaultIds.slice(0, 11), [
    "labels.plan",
    "plannedComponents.0.index",
    "plannedComponents.0.label",
    "plannedComponents.1.index",
    "plannedComponents.1.label",
    "plannedComponents.2.index",
    "plannedComponents.2.label",
    "learners.0.label",
    "learners.1.label",
    "learners.2.label",
    "learners.3.label",
  ]);
  assert.equal(defaultIds.length, 28);
  assert.ok(defaultIds.includes("trays.0.compartments.0.label"));
  assert.ok(defaultIds.includes("labels.missing"));

  const changedInput = stockContracts[preset].fixtures[3].input;
  const changedIds = fixtures
    .slots(preset, changedInput, fixtures.theme())
    .map((slot) => {
      return slot.slotId;
    });
  assert.equal(changedIds.length, 27);
  assert.ok(changedIds.includes("trays.0.compartments.0.index"));
  assert.ok(!changedIds.includes("labels.missing"));
  [fixtures.classic(), fixtures.theme("figtreeStudio")].forEach((source) => {
    const markup = fixtures.render(preset, changedInput, source, 150);
    assert.ok(!markup.includes(changedInput.labels.missing));
  });
});

test("school lunch classifies shipped fixtures honestly across Classic and curated faces", () => {
  const curatedFaces = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
  stockContracts[preset].fixtures.forEach((fixture) => {
    const classic = fixtures.classic();
    assert.equal(fixtures.report(preset, fixture.input, classic).ok, true);
    [0, 42, 92, 108, 150, 179].forEach((frame) => {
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
      [0, 42, 92, 108, 150, 179].forEach((frame) => {
        assert.doesNotThrow(() => {
          return fixtures.render(preset, fixture.input, source, frame);
        });
      });
    });
  });
});
