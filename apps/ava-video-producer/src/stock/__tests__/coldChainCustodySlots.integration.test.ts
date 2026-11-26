/** Cold Chain Custody slot inventory and shipped fixture outcomes. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { ChosenClassroomClusterColdChainFixtures as fixtures } from "./ChosenClassroomClusterColdChainFixtures";

const preset = "cold-chain-custody";

function _getSlotIdSet(input: unknown): ReadonlySet<string> {
  return new Set(
    fixtures.slots(preset, input, fixtures.theme()).map((slot) => {
      return slot.slotId;
    }),
  );
}

test("cold chain custody declares monitoring, ledger, and identity ribbon slots only when mounted", () => {
  const defaultIds = _getSlotIdSet(stockContracts[preset].defaultInput);
  assert.ok(defaultIds.has("sceneLabel"));
  assert.ok(defaultIds.has("copy.schematic"));
  assert.ok(defaultIds.has("stops.0.label"));
  assert.ok(defaultIds.has("crates.0.label"));
  assert.ok(defaultIds.has("crates.0.id"));
  assert.ok(defaultIds.has("copy.logged"));
  assert.ok(defaultIds.has("totals.logged"));
  assert.ok(defaultIds.has("copy.total"));
  assert.ok(defaultIds.has("totals.total"));
  assert.ok(defaultIds.has("copy.arrival"));

  const togglesIds = _getSlotIdSet(stockContracts[preset].fixtures[4].input);
  assert.equal(togglesIds.has("crates.0.id"), false);
  assert.equal(togglesIds.has("copy.logged"), false);
  assert.equal(togglesIds.has("totals.logged"), false);
  assert.equal(togglesIds.has("copy.total"), false);
  assert.equal(togglesIds.has("totals.total"), false);
  assert.ok(togglesIds.has("copy.acknowledged"));
  assert.ok(togglesIds.has("copy.arrival"));
});

test("cold chain custody classifies shipped fixtures honestly across Classic and curated faces", () => {
  const curatedPass: ReadonlySet<string> = new Set([
    "default",
    "minimum",
    "changed",
    "toggles",
  ]);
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
