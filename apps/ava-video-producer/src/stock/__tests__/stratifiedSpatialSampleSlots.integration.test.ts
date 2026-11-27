/** Stratified Spatial Sample slot inventory and shipped fixture outcomes. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { SpecimenStormwaterStratifiedShadeFixtures as fixtures } from "./SpecimenStormwaterStratifiedShadeFixtures";

const preset = "stratified-spatial-sample";

test("stratified spatial sample declares stratum, site key, conditional site label, copy, and count slots", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  assert.deepEqual(
    fixtures.slots(preset, defaultInput, fixtures.theme()).map((slot) => {
      return slot.slotId;
    }),
    [
      "strata.0.key",
      "strata.0.label",
      "strata.0.fraction",
      "strata.0.calloutKey",
      "strata.1.key",
      "strata.1.label",
      "strata.1.fraction",
      "strata.1.calloutKey",
      "sites.0.key",
      "sites.0.label",
      "sites.1.key",
      "sites.2.key",
      "sites.3.key",
      "sites.3.label",
      "sites.4.key",
      "copy.context",
      "copy.selected",
      "copy.eligible",
      "copy.unsampled",
      "copy.unit",
      "counts.selected",
      "counts.eligible",
      "counts.unsampled",
    ],
  );
  const changedIds = new Set(
    fixtures
      .slots(preset, stockContracts[preset].fixtures[3].input, fixtures.theme())
      .map((slot) => {
        return slot.slotId;
      }),
  );
  assert.equal(changedIds.has("sites.1.label"), true);
  assert.equal(changedIds.has("sites.4.label"), true);
});

test("stratified spatial sample classifies shipped fixtures honestly across Classic and curated faces", () => {
  stockContracts[preset].fixtures.forEach((fixture) => {
    (["arial", "figtreeStudio", "inter", "jetbrainsMono"] as const).forEach(
      (font) => {
        const source = fixtures.theme(font);
        const report = fixtures.report(preset, fixture.input, source);
        if (fixture.id === "dense" && font === "jetbrainsMono") {
          assert.equal(report.ok, false);
          assert.ok(
            report.issues.some((issue) => {
              return (
                issue.slotId === "sites.9.key" &&
                issue.reason === "word-overflow"
              );
            }),
            JSON.stringify(report.issues),
          );
          assert.throws(() => {
            return fixtures.render(preset, fixture.input, source, 150);
          }, /sites\.9\.key/);
          return;
        }
        assert.equal(
          report.ok,
          true,
          `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
        );
        [0, 18, 36, 72, 116, 150, 179].forEach((frame) => {
          assert.doesNotThrow(() => {
            return fixtures.render(preset, fixture.input, source, frame);
          });
        });
      },
    );
  });
});
