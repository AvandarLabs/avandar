/** Bounded Location Displacement slot inventory and fixture outcomes. */

import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { stockContracts } from "../registry/stockContracts";
import { BoundaryBoundedCarbonCatchmentFixtures as fixtures } from "./BoundaryBoundedCarbonCatchmentFixtures";
import type { Input } from "../presets/BoundedLocationDisplacement/BoundedLocationDisplacement.schema";

const preset = "bounded-location-displacement";

function _getSlotIds(input: Input): string[] {
  return fixtures.slots(preset, input, fixtures.theme()).map(prop("slotId"));
}

test("bounded location declares headings, bound rows, approximate rows, and map marker indices", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  assert.deepEqual(_getSlotIds(defaultInput), [
    "copy.context",
    "labels.source",
    "labels.display",
    "copy.before",
    "copy.after",
    "labels.bound",
    "locations.0.bound",
    "locations.1.bound",
    "locations.0.approximateIndex",
    "locations.0.label",
    "locations.0.approximate",
    "locations.1.approximateIndex",
    "locations.1.label",
    "locations.1.approximate",
    "locations.0.localIndex",
    "locations.1.localIndex",
    "locations.0.publicIndex",
    "locations.1.publicIndex",
  ]);

  const minimumInput = stockContracts[preset].fixtures[1].input;
  assert.equal(_getSlotIds(minimumInput).length, 12);
});

test("bounded location admits all shipped fixtures across Classic and curated faces", () => {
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
        [30, 70, 90, 150].forEach((frame) => {
          assert.doesNotThrow(() => {
            return fixtures.render(preset, fixture.input, source, frame);
          });
        });
      });
    },
  );
});
