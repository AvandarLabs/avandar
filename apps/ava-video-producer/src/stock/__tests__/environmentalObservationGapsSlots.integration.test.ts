/** Environmental Observation Gaps slot inventory and fixture outcomes. */

import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { stockContracts } from "../registry/stockContracts";
import { ContourDoseObservationGlobeFixtures as fixtures } from "./ContourDoseObservationGlobeFixtures";

const preset = "environmental-observation-gaps";

function _getSlotIds(input: unknown): string[] {
  return fixtures.slots(preset, input, fixtures.theme()).map(prop("slotId"));
}

test("environmental observation gaps declares conditional field-check and coverage slots cleanly", () => {
  const contract = stockContracts[preset];
  assert.equal(contract.textLayout?.structuralSchema, contract.inputSchema);
  const defaultIds = _getSlotIds(contract.defaultInput);
  assert.ok(defaultIds.includes("copy.fieldCheck"));
  assert.ok(defaultIds.includes("copy.pointSupport"));
  assert.ok(defaultIds.includes("fieldChecks.0.number"));
  assert.ok(defaultIds.includes("fieldChecks.0.badge"));
  assert.ok(defaultIds.includes("copy.observed"));
  assert.ok(defaultIds.includes("coverage.observedValue"));
  assert.ok(defaultIds.includes("cells.0.label"));
  assert.ok(defaultIds.includes("cells.5.value"));

  const minimumIds = _getSlotIds(contract.fixtures[1].input);
  assert.ok(!minimumIds.includes("copy.fieldCheck"));
  assert.ok(!minimumIds.includes("copy.pointSupport"));
  assert.ok(!minimumIds.includes("fieldChecks.0.number"));
  assert.ok(!minimumIds.includes("fieldChecks.0.badge"));
  assert.ok(!minimumIds.includes("copy.observed"));
  assert.ok(!minimumIds.includes("coverage.observedValue"));
});

test("environmental observation gaps classifies shipped fixtures across Classic and curated faces", () => {
  const curatedFaces = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
  stockContracts[preset].fixtures.forEach((fixture) => {
    const classic = fixtures.theme("arial");
    assert.equal(fixtures.report(preset, fixture.input, classic).ok, true);
    [24, 60, 150].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, fixture.input, classic, frame);
      });
    });

    curatedFaces.forEach((font) => {
      const source = fixtures.theme(font);
      const report = fixtures.report(preset, fixture.input, source);
      assert.equal(report.ok, false, `${fixture.id}/${font}`);
      const expectedReason =
        fixture.id === "dense" || fixture.id === "separated-checks"
          ? "unsupported-sequence"
          : "height-overflow";
      assert.ok(
        report.issues.some((issue) => {
          return issue.reason === expectedReason;
        }),
        `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
      );
      assert.throws(() => {
        return fixtures.render(preset, fixture.input, source, 150);
      });
    });
  });
});
