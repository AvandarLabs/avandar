/** Interpreted Case Dialogue slot inventory and shipped fixture outcomes. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { GrievanceHabitatDialogueLocationFixtures as fixtures } from "./GrievanceHabitatDialogueLocationFixtures";

const preset = "interpreted-case-dialogue";

function _getSlotIds(input: unknown): string[] {
  return fixtures.slots(preset, input, fixtures.theme()).map((slot) => {
    return slot.slotId;
  });
}

test("interpreted case dialogue declares legend, people, and all twelve bubble slots", () => {
  assert.deepEqual(_getSlotIds(stockContracts[preset].defaultInput), [
    "labels.example",
    "labels.original",
    "labels.interpreted",
    "people.participant",
    "people.worker",
    "people.interpreter",
    "turns.0.original.speaker",
    "turns.0.original.language",
    "turns.0.original.text",
    "turns.0.interpreted.speaker",
    "turns.0.interpreted.language",
    "turns.0.interpreted.text",
    "turns.1.original.speaker",
    "turns.1.original.language",
    "turns.1.original.text",
    "turns.1.interpreted.speaker",
    "turns.1.interpreted.language",
    "turns.1.interpreted.text",
  ]);
});

test("interpreted case dialogue classifies shipped fixtures honestly across Classic and curated faces", () => {
  const curatedFaces = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
  stockContracts[preset].fixtures.forEach((fixture) => {
    const classic = fixtures.theme("arial");
    assert.equal(fixtures.report(preset, fixture.input, classic).ok, true);
    [24, 55, 110, 150].forEach((frame) => {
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
          report.issues.some((issue) => {
            return issue.reason === "unsupported-sequence";
          }),
          `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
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
      [24, 55, 110, 150].forEach((frame) => {
        assert.doesNotThrow(() => {
          return fixtures.render(preset, fixture.input, source, frame);
        });
      });
    });
  });
});
