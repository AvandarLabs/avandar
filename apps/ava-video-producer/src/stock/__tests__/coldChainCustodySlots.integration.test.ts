/** Cold Chain Custody slot inventory and shipped fixture outcomes. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { ChosenClassroomClusterColdChainFixtures as fixtures } from "./ChosenClassroomClusterColdChainFixtures";

const preset = "cold-chain-custody";

function _getSlotIds(input: unknown): string[] {
  return fixtures.slots(preset, input, fixtures.theme()).map((slot) => {
    return slot.slotId;
  });
}

test("cold chain custody declares monitoring, ledger, and identity ribbon slots only when mounted", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  const defaultIds = _getSlotIds(defaultInput);
  assert.ok(defaultIds.includes("sceneLabel"));
  assert.ok(defaultIds.includes("copy.schematic"));
  assert.ok(defaultIds.includes("stops.0.label"));
  assert.ok(defaultIds.includes("crates.0.label"));
  assert.ok(defaultIds.includes("crates.0.id"));
  assert.ok(defaultIds.includes("copy.logged"));
  assert.ok(defaultIds.includes("totals.logged"));
  assert.ok(defaultIds.includes("copy.total"));
  assert.ok(defaultIds.includes("totals.total"));
  assert.ok(defaultIds.includes("copy.arrival"));

  const togglesInput = stockContracts[preset].fixtures[4].input;
  const togglesIds = _getSlotIds(togglesInput);
  assert.equal(togglesIds.includes("crates.0.id"), false);
  assert.equal(togglesIds.includes("copy.logged"), false);
  assert.equal(togglesIds.includes("totals.logged"), false);
  assert.equal(togglesIds.includes("copy.total"), false);
  assert.equal(togglesIds.includes("totals.total"), false);
  assert.ok(togglesIds.includes("copy.acknowledged"));
  assert.ok(togglesIds.includes("copy.arrival"));
});

test("cold chain custody classifies shipped fixtures honestly across Classic and curated faces", () => {
  const curatedPass = new Set(["default", "minimum", "changed", "toggles"]);
  (["arial", "figtreeStudio", "inter", "jetbrainsMono"] as const).forEach(
    (font) => {
      const source = fixtures.theme(font);
      stockContracts[preset].fixtures.forEach((fixture) => {
        const report = fixtures.report(preset, fixture.input, source);
        const shouldPass = font === "arial" || curatedPass.has(fixture.id);
        assert.equal(
          report.ok,
          shouldPass,
          `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
        );
        if (shouldPass) {
          [32, 82, 150].forEach((frame) => {
            assert.doesNotThrow(() => {
              return fixtures.render(preset, fixture.input, source, frame);
            });
          });
        } else {
          assert.ok(
            report.issues.some((issue) => {
              return issue.reason === "unsupported-sequence";
            }),
            `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
          );
        }
      });
    },
  );
});
