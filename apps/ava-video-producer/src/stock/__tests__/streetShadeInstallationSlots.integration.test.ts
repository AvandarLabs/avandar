/** Street Shade Installation slot inventory and shipped fixture outcomes. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { SpecimenStormwaterStratifiedShadeFixtures as fixtures } from "./SpecimenStormwaterStratifiedShadeFixtures";

const preset = "street-shade-installation";

test("street shade installation declares header, active stage, zone, legend, conditional balance, and disclaimer slots", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  assert.deepEqual(
    fixtures.slots(preset, defaultInput, fixtures.theme()).map((slot) => {
      return slot.slotId;
    }),
    [
      "copy.map",
      "referenceCondition",
      "decision.actorLabel",
      "decision.actionLabel",
      "copy.existing",
      "copy.added",
      "copy.proposal",
      "zones.0.label",
      "zones.1.label",
      "installations.0.label",
      "installations.0.zoneLabel",
      "installations.1.label",
      "installations.1.zoneLabel",
      "areaBalance",
      "copy.disclaimer",
    ],
  );
  const changedIds = new Set(
    fixtures
      .slots(preset, stockContracts[preset].fixtures[3].input, fixtures.theme())
      .map((slot) => {
        return slot.slotId;
      }),
  );
  assert.equal(changedIds.has("copy.installed"), true);
  assert.equal(changedIds.has("copy.proposal"), false);

  const zeroAddedIds = new Set(
    fixtures
      .slots(preset, stockContracts[preset].fixtures[5].input, fixtures.theme())
      .map((slot) => {
        return slot.slotId;
      }),
  );
  assert.equal(zeroAddedIds.has("areaBalance"), false);
});

test("street shade installation classifies every shipped fixture honestly across Classic and curated faces", () => {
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
        [0, 36, 66, 96, 108, 150, 179].forEach((frame) => {
          assert.doesNotThrow(() => {
            return fixtures.render(preset, fixture.input, source, frame);
          });
        });
      },
    );
  });
});
