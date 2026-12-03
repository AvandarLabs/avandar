/** Cluster Epicurve Link slot inventory and shipped fixture outcomes. */

import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { stockContracts } from "../registry/stockContracts";
import { ChosenClassroomClusterColdChainFixtures as fixtures } from "./ChosenClassroomClusterColdChainFixtures";

const preset = "cluster-epicurve-link";

function _getSlotIdSet(input: unknown): ReadonlySet<string> {
  return new Set(
    fixtures.slots(preset, input, fixtures.theme()).map(prop("slotId")),
  );
}

test("cluster epicurve link declares lifted slots only for investigated cases", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  const ids = _getSlotIdSet(defaultInput);
  assert.ok(ids.has("copy.context"));
  assert.ok(ids.has("copy.unknownMarker"));
  assert.ok(ids.has("histogram.bins.3.axis"));
  assert.ok(ids.has("timeBins.0.number"));
  assert.ok(ids.has("cases.0.key"));
  assert.ok(ids.has("cases.0.segment"));
  assert.ok(ids.has("cases.0.lifted"));
  assert.ok(ids.has("cases.2.lifted"));
  assert.equal(ids.has("cases.3.lifted"), false);
  assert.equal(ids.has("cases.4.lifted"), false);

  const minimumIds = _getSlotIdSet(stockContracts[preset].fixtures[1].input);
  assert.ok(minimumIds.has("cases.0.lifted"));
  assert.equal(minimumIds.has("cases.1.lifted"), false);
  assert.equal(minimumIds.has("cases.2.lifted"), false);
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
