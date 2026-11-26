/** Catchment Union Gaps slot inventory and shipped fixture outcomes. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { BoundaryBoundedCarbonCatchmentFixtures as fixtures } from "./BoundaryBoundedCarbonCatchmentFixtures";
import type { Input } from "../presets/CatchmentUnionGaps/CatchmentUnionGaps.schema";

const preset = "catchment-union-gaps";

function _getSlotIds(input: Input): string[] {
  return fixtures.slots(preset, input, fixtures.theme()).map((slot) => {
    return slot.slotId;
  });
}

test("catchment union declares catchments, households, and only the active measure copy slot", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  const defaultIds = _getSlotIds(defaultInput);
  assert.ok(
    defaultIds.includes("catchments.0.label") &&
      defaultIds.includes("households.0.index") &&
      defaultIds.includes("households.0.label") &&
      defaultIds.includes("copy.households") &&
      !defaultIds.includes("copy.members") &&
      defaultIds.includes("summary.coveredCount"),
  );
  assert.equal(defaultIds.length, 19);

  const memberInput: Input = { ...defaultInput, measure: "members" };
  const memberIds = _getSlotIds(memberInput);
  assert.equal(memberIds.includes("copy.members"), true);
  assert.equal(memberIds.includes("copy.households"), false);
});

test("catchment union classifies shipped fixtures honestly across Classic and curated faces", () => {
  const expectedFail: Readonly<Record<string, readonly string[]>> = {
    arial: [],
    figtreeStudio: ["dense"],
    inter: ["dense"],
    jetbrainsMono: ["dense"],
  };
  (["arial", "figtreeStudio", "inter", "jetbrainsMono"] as const).forEach(
    (font) => {
      const source = fixtures.theme(font);
      stockContracts[preset].fixtures.forEach((fixture) => {
        const report = fixtures.report(preset, fixture.input, source);
        const shouldPass = !expectedFail[font].includes(fixture.id);
        assert.equal(
          report.ok,
          shouldPass,
          `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
        );
        if (shouldPass) {
          [0, 72, 150].forEach((frame) => {
            assert.doesNotThrow(() => {
              return fixtures.render(preset, fixture.input, source, frame);
            });
          });
        } else {
          assert.ok(
            report.issues.some((issue) => {
              return (
                issue.slotId === "households.9.index" &&
                issue.reason === "word-overflow"
              );
            }),
            `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
          );
        }
      });
    },
  );
});
