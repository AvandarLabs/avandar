/** Journal Receipts slot inventory and shipped fixture outcomes. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { JournalParameterOfflinePocketFixtures as fixtures } from "./JournalParameterOfflinePocketFixtures";

const preset = "journal-receipts";

const COPY_IDS = [
  "copy.journal",
  "copy.disconnected",
  "copy.reconnected",
  "copy.pending",
  "copy.acknowledged",
  "copy.receiptPocket",
  "copy.example",
];

function _getSlotIds(input: unknown): string[] {
  return fixtures.slots(preset, input, fixtures.theme()).map((slot) => {
    return slot.slotId;
  });
}

test("journal receipts declares copy, entry, and mounted receipt slots only when labels are shown", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  assert.deepEqual(_getSlotIds(defaultInput), [
    ...COPY_IDS,
    "entries.0.label",
    "entries.0.id",
    "entries.1.label",
    "entries.1.id",
    "entries.2.label",
    "entries.2.id",
    "receipts.0.label",
    "receipts.0.entryId",
    "receipts.1.label",
    "receipts.1.entryId",
  ]);
  assert.deepEqual(_getSlotIds({ ...defaultInput, showLabels: false }), []);
  assert.deepEqual(_getSlotIds({ ...defaultInput, showIdentifiers: false }), [
    ...COPY_IDS,
    "entries.0.label",
    "entries.1.label",
    "entries.2.label",
    "receipts.0.label",
    "receipts.1.label",
  ]);
});

test("journal receipts omits receipt slots whose launch cue exceeds frame 179", () => {
  const denseInput = stockContracts[preset].fixtures[2].input;
  const slowStaggerSource = fixtures.patchTheme({
    patch: {
      other: {
        video: {
          atomic: {
            tempo: { slow: 0.8 },
            multiplier: { high: 3 },
          },
          semantic: {
            motion: {
              tempo: "$atomic.tempo.slow",
              staggerScale: "$atomic.multiplier.high",
            },
          },
        },
      },
    },
  });
  const slotIds = fixtures
    .slots(preset, denseInput, slowStaggerSource)
    .map((slot) => {
      return slot.slotId;
    });
  assert.ok(slotIds.includes("receipts.2.label"));
  assert.ok(!slotIds.includes("receipts.3.label"));
  assert.ok(!slotIds.includes("receipts.4.label"));
});

test("journal receipts classifies shipped fixtures honestly across Classic and curated faces", () => {
  const curatedFaces = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
  stockContracts[preset].fixtures.forEach((fixture) => {
    const classic = fixtures.theme("arial");
    assert.equal(fixtures.report(preset, fixture.input, classic).ok, true);
    [0, 18, 56, 71, 150, 179].forEach((frame) => {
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
      assert.throws(() => {
        return fixtures.render(preset, fixture.input, source, 150);
      });
    });
  });
});
