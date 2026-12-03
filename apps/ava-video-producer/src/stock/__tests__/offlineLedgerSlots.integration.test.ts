/** Offline Ledger slot inventory and shipped fixture outcomes. */

import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { stockContracts } from "../registry/stockContracts";
import { JournalParameterOfflinePocketFixtures as fixtures } from "./JournalParameterOfflinePocketFixtures";

const preset = "offline-ledger";

function _getSlotIds(input: unknown): string[] {
  return fixtures.slots(preset, input, fixtures.theme()).map(prop("slotId"));
}

test("offline ledger declares captions, surface label, and entry slots only when labels are shown", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  assert.deepEqual(_getSlotIds(defaultInput), [
    "copy.connected",
    "copy.offline",
    "copy.storage",
    "copy.retained",
    "copy.example",
    "surfaceLabel",
    "entries.0.label",
    "entries.0.value",
    "entries.1.label",
    "entries.1.value",
    "entries.2.label",
    "entries.2.value",
  ]);
  assert.deepEqual(_getSlotIds({ ...defaultInput, showLabels: false }), []);
  assert.deepEqual(_getSlotIds(stockContracts[preset].fixtures[1].input), [
    "copy.connected",
    "copy.offline",
    "copy.storage",
    "copy.retained",
    "copy.example",
    "surfaceLabel",
    "entries.0.label",
    "entries.0.value",
  ]);
});

test("offline ledger classifies shipped fixtures honestly across Classic and curated faces", () => {
  const curatedFaces = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
  stockContracts[preset].fixtures.forEach((fixture) => {
    const classic = fixtures.theme("arial");
    assert.equal(fixtures.report(preset, fixture.input, classic).ok, true);
    [0, 18, 44, 108, 150, 179].forEach((frame) => {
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
            return (
              issue.slotId === "copy.storage" &&
              issue.reason === "height-overflow"
            );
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
      [0, 18, 44, 108, 150, 179].forEach((frame) => {
        assert.doesNotThrow(() => {
          return fixtures.render(preset, fixture.input, source, frame);
        });
      });
    });
  });
});
