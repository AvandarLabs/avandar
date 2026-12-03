/** Public Works Measurement Check slot inventory and fixture outcomes. */

import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { stockContracts } from "../registry/stockContracts";
import { ParcelPopulationConversationWorksFixtures as fixtures } from "./ParcelPopulationConversationWorksFixtures";

const preset = "public-works-measurement-check";

function _getSlotIds(input: unknown): string[] {
  return fixtures.slots(preset, input, fixtures.theme()).map(prop("slotId"));
}

test("public works measurement check declares specification, observation, observer, and optional difference slots", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  assert.deepEqual(_getSlotIds(defaultInput), [
    "labels.example",
    "labels.specification",
    "specification.label",
    "specification.length",
    "specification.unit",
    "labels.observation",
    "observation.label",
    "observation.length",
    "observation.sourceLabel",
    "observers.0.label",
    "observers.1.label",
    "labels.difference",
    "difference.value",
  ]);
  const minimumInput = stockContracts[preset].fixtures[1].input;
  assert.deepEqual(_getSlotIds(minimumInput), [
    "labels.example",
    "labels.specification",
    "specification.label",
    "specification.length",
    "specification.unit",
    "labels.observation",
    "observation.label",
    "observation.length",
    "observation.sourceLabel",
    "observers.0.label",
    "observers.1.label",
  ]);
});

test("public works measurement check classifies shipped fixtures honestly across Classic and curated faces", () => {
  const curatedFaces = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
  stockContracts[preset].fixtures.forEach((fixture) => {
    const classic = fixtures.theme("arial");
    assert.equal(fixtures.report(preset, fixture.input, classic).ok, true);
    [0, 36, 72, 108, 150, 179].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, fixture.input, classic, frame);
      });
    });

    curatedFaces.forEach((font) => {
      const source = fixtures.theme(font);
      const report = fixtures.report(preset, fixture.input, source);
      if (fixture.id === "minimum") {
        assert.equal(
          report.ok,
          true,
          `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
        );
        return;
      }
      assert.equal(report.ok, false, `${fixture.id}/${font} must reject`);
      const expectedReason =
        fixture.id === "dense" ? "unsupported-sequence" : "height-overflow";
      assert.ok(
        report.issues.some((issue) => {
          return issue.reason === expectedReason;
        }),
        `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
      );
      assert.throws(() => {
        return fixtures.render(preset, fixture.input, source, 150);
      });
    });
  });
});
