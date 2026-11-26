/** Cluster Epicurve Link slot inventory and shipped fixture outcomes. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { ChosenClassroomClusterColdChainFixtures as fixtures } from "./ChosenClassroomClusterColdChainFixtures";

const preset = "cluster-epicurve-link";

function _getSlotIds(input: unknown): string[] {
  return fixtures.slots(preset, input, fixtures.theme()).map((slot) => {
    return slot.slotId;
  });
}

test("cluster epicurve link declares lifted slots only for investigated cases", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  const ids = _getSlotIds(defaultInput);
  assert.ok(ids.includes("copy.context"));
  assert.ok(ids.includes("copy.unknownMarker"));
  assert.ok(ids.includes("histogram.bins.3.axis"));
  assert.ok(ids.includes("timeBins.0.number"));
  assert.ok(ids.includes("cases.0.key"));
  assert.ok(ids.includes("cases.0.segment"));
  assert.ok(ids.includes("cases.0.lifted"));
  assert.ok(ids.includes("cases.2.lifted"));
  assert.equal(ids.includes("cases.3.lifted"), false);
  assert.equal(ids.includes("cases.4.lifted"), false);

  const minimumInput = stockContracts[preset].fixtures[1].input;
  const minimumIds = _getSlotIds(minimumInput);
  assert.ok(minimumIds.includes("cases.0.lifted"));
  assert.equal(minimumIds.includes("cases.1.lifted"), false);
  assert.equal(minimumIds.includes("cases.2.lifted"), false);
});

test("cluster epicurve link admits all shipped fixtures across Classic and curated faces", () => {
  (["arial", "figtreeStudio", "inter", "jetbrainsMono"] as const).forEach(
    (font) => {
      const source = fixtures.theme(font);
      stockContracts[preset].fixtures.forEach((fixture) => {
        const report = fixtures.report(preset, fixture.input, source);
        assert.equal(
          report.ok,
          true,
          `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
        );
        [24, 60, 150].forEach((frame) => {
          assert.doesNotThrow(() => {
            return fixtures.render(preset, fixture.input, source, frame);
          });
        });
      });
    },
  );
});
