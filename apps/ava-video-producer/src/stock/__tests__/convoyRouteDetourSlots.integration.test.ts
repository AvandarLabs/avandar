/** Convoy Route Detour slot inventory and shipped fixture classification. */

import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { stockContracts } from "../registry/stockContracts";
import { HandoverConvoyPracticeSatchelFixtures as fixtures } from "./HandoverConvoyPracticeSatchelFixtures";

const preset = "convoy-route-detour";

function _getSlotIds(input: unknown): string[] {
  return fixtures.slots(preset, input, fixtures.theme()).map(prop("slotId"));
}

test("convoy route detour declares header, locations, obstruction, optional route labels, and numeral slots", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  assert.deepEqual(_getSlotIds(defaultInput), [
    "scenarioCaption",
    "locations.depotLabel",
    "locations.destinationLabel",
    "locations.junctionLabel",
    "obstruction.label",
    "routes.0.label",
    "routes.1.label",
    "copy.index.0",
    "copy.index.1",
    "copy.index.2",
    "landmarks.0",
    "landmarks.1",
    "landmarks.2",
  ]);
  const hiddenRoutes = stockContracts[preset].fixtures[1].input;
  assert.deepEqual(_getSlotIds(hiddenRoutes), [
    "scenarioCaption",
    "locations.depotLabel",
    "locations.destinationLabel",
    "locations.junctionLabel",
    "obstruction.label",
    "copy.index.0",
    "copy.index.1",
    "copy.index.2",
    "landmarks.0",
    "landmarks.1",
    "landmarks.2",
  ]);
});

test("convoy route detour classifies shipped fixtures honestly across Classic and curated faces", () => {
  const curatedFaces = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
  stockContracts[preset].fixtures.forEach((fixture) => {
    const classic = fixtures.theme("arial");
    assert.equal(fixtures.report(preset, fixture.input, classic).ok, true);
    [0, 50, 78, 150, 179].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, fixture.input, classic, frame);
      });
    });
    curatedFaces.forEach((font) => {
      const source = fixtures.theme(font);
      const report = fixtures.report(preset, fixture.input, source);
      if (fixture.id === "stationary-closure") {
        assert.equal(report.ok, false, `stationary-closure/${font}`);
        assert.ok(
          report.issues.some((issue) => {
            return (
              issue.slotId.startsWith("landmarks.") &&
              (issue.reason === "word-overflow" ||
                issue.reason === "height-overflow")
            );
          }),
          JSON.stringify(report.issues),
        );
        assert.throws(() => {
          return fixtures.render(preset, fixture.input, source, 150);
        }, /landmarks\./);
        return;
      }
      assert.equal(
        report.ok,
        true,
        `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
      );
      assert.doesNotThrow(() => {
        return fixtures.render(preset, fixture.input, source, 150);
      });
    });
  });
});
