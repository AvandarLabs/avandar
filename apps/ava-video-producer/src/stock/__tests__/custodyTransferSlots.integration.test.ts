/** Custody Transfer slot inventory and shipped fixture outcomes. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { CustodyDashboardApertureDetourFixtures as fixtures } from "./CustodyDashboardApertureDetourFixtures";

const preset = "custody-transfer";

test("custody transfer declares holder, object, detail, and phase-active status slots only when labels are shown", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  assert.deepEqual(
    fixtures.slots(preset, defaultInput, fixtures.theme()).map((slot) => {
      return slot.slotId;
    }),
    [
      "object.label",
      "object.details.0",
      "object.details.1",
      "holders.sender",
      "holders.recipient",
      "copy.offered",
      "copy.accepted",
      "copy.responsible",
      "copy.example",
    ],
  );

  const minimumInput = stockContracts[preset].fixtures[1].input;
  assert.deepEqual(fixtures.slots(preset, minimumInput, fixtures.theme()), []);

  const changedInput = stockContracts[preset].fixtures[3].input;
  assert.deepEqual(
    fixtures.slots(preset, changedInput, fixtures.theme()).map((slot) => {
      return slot.slotId;
    }),
    [
      "object.label",
      "object.details.0",
      "holders.sender",
      "holders.recipient",
      "copy.offered",
      "copy.waiting",
      "copy.responsible",
      "copy.example",
    ],
  );
});

test("custody transfer classifies shipped fixtures honestly across Classic and curated faces", () => {
  stockContracts[preset].fixtures.forEach((fixture) => {
    (["arial", "figtreeStudio", "inter", "jetbrainsMono"] as const).forEach(
      (font) => {
        const source = fixtures.theme(font);
        const report = fixtures.report(preset, fixture.input, source);
        assert.equal(
          report.ok,
          true,
          `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
        );
        [0, 36, 72, 90, 150, 179].forEach((frame) => {
          assert.doesNotThrow(() => {
            return fixtures.render(preset, fixture.input, source, frame);
          });
        });
      },
    );
  });
});
