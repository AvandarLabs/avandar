/** Boundary Regrouping Effect slot inventory and shipped fixture outcomes. */

import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { stockContracts } from "../registry/stockContracts";
import { BoundaryBoundedCarbonCatchmentFixtures as fixtures } from "./BoundaryBoundedCarbonCatchmentFixtures";
import type { Input } from "../presets/BoundaryRegroupingEffect/BoundaryRegroupingEffect.schema";

const preset = "boundary-regrouping-effect";

function _getSlotIds(input: Input): string[] {
  return fixtures.slots(preset, input, fixtures.theme()).map(prop("slotId"));
}

test("boundary regrouping declares cell values and rate unit slots only when mounted", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  const defaultIds = _getSlotIds(defaultInput);
  assert.ok(
    defaultIds.includes("copy.context") &&
      defaultIds.includes("cells.0.label") &&
      defaultIds.includes("cells.0.values") &&
      defaultIds.includes("groupings.0.label") &&
      defaultIds.includes("groupings.1.label") &&
      defaultIds.includes("groupings.0.zones.0.cellKey") &&
      defaultIds.includes("copy.per") &&
      defaultIds.includes("rateBase"),
  );
  assert.equal(defaultIds.length, 38);

  const countHiddenInput: Input = {
    ...defaultInput,
    measure: "count",
    showCellValues: false,
  };
  const countHiddenIds = _getSlotIds(countHiddenInput);
  assert.equal(countHiddenIds.includes("cells.0.values"), false);
  assert.equal(countHiddenIds.includes("copy.per"), false);
  assert.equal(countHiddenIds.includes("rateBase"), false);
  assert.equal(countHiddenIds.length, 32);
});

test("boundary regrouping admits all shipped fixtures across Classic and curated faces", () => {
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
        [18, 60, 90, 150].forEach((frame) => {
          assert.doesNotThrow(() => {
            return fixtures.render(preset, fixture.input, source, frame);
          });
        });
      });
    },
  );
});
