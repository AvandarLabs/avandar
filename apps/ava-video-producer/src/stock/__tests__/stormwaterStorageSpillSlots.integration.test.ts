/** Stormwater Storage Spill slot inventory and shipped fixture outcomes. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { SpecimenStormwaterStratifiedShadeFixtures as fixtures } from "./SpecimenStormwaterStratifiedShadeFixtures";

const preset = "stormwater-storage-spill";

test("stormwater storage spill declares header, capacity, key, destination, conditional balance, and disclaimer slots", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  assert.deepEqual(
    fixtures.slots(preset, defaultInput, fixtures.theme()).map((slot) => {
      return slot.slotId;
    }),
    [
      "boundary.locationLabel",
      "boundary.periodLabel",
      "decision.actorLabel",
      "decision.actionLabel",
      "copy.inflow",
      "copy.capacity",
      "detentionCapacityM3",
      "keys.physical.infiltration",
      "keys.physical.discharge",
      "keys.physical.detained",
      "keys.physical.overflow",
      "keys.caption.infiltration",
      "copy.infiltration",
      "destinations.infiltration.amount",
      "keys.caption.detained",
      "copy.detained",
      "destinations.detained.amount",
      "keys.caption.discharge",
      "copy.discharge",
      "destinations.discharge.amount",
      "keys.caption.overflow",
      "copy.overflow",
      "destinations.overflow.amount",
      "balance",
      "copy.disclaimer",
    ],
  );
  const minimumIds = fixtures
    .slots(preset, stockContracts[preset].fixtures[1].input, fixtures.theme())
    .map((slot) => {
      return slot.slotId;
    });
  assert.equal(new Set(minimumIds).has("balance"), false);
  assert.equal(minimumIds[11], "keys.caption.overflow");
});

const OVERFLOWING_CAPTION_FIXTURES = new Set(["dense", "left-hidden"]);

test("stormwater storage spill classifies every shipped fixture honestly across Classic and curated faces", () => {
  stockContracts[preset].fixtures.forEach((fixture) => {
    (["arial", "figtreeStudio", "inter", "jetbrainsMono"] as const).forEach(
      (font) => {
        const source = fixtures.theme(font);
        const report = fixtures.report(preset, fixture.input, source);
        if (font !== "arial" && OVERFLOWING_CAPTION_FIXTURES.has(fixture.id)) {
          assert.equal(report.ok, false, `${fixture.id}/${font}`);
          assert.ok(
            report.issues.some((issue) => {
              return (
                issue.slotId === "copy.infiltration" &&
                issue.reason === "word-overflow"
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
        [0, 36, 48, 84, 108, 150, 179].forEach((frame) => {
          assert.doesNotThrow(() => {
            return fixtures.render(preset, fixture.input, source, frame);
          });
        });
      },
    );
  });
});
