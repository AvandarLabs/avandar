/** Specimen Aliquot Balance slot inventory and shipped fixture outcomes. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { SpecimenStormwaterStratifiedShadeFixtures as fixtures } from "./SpecimenStormwaterStratifiedShadeFixtures";

const preset = "specimen-aliquot-balance";
const CJK_ID_FIXTURES = new Map<string, string>([
  ["minimum", "aliquots.0.id"],
  ["dense", "parent.id"],
  ["changed", "aliquots.0.id"],
]);

test("specimen aliquot balance declares caption, tube, ledger, and conditional lineage and equation slots", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  assert.deepEqual(
    fixtures.slots(preset, defaultInput, fixtures.theme()).map((slot) => {
      return slot.slotId;
    }),
    [
      "sceneLabel",
      "unitLabel",
      "parent.volume",
      "parent.label",
      "parent.id",
      "aliquots.0.volume",
      "aliquots.0.label",
      "aliquots.0.id",
      "aliquots.1.volume",
      "aliquots.1.label",
      "aliquots.1.id",
      "copy.source",
      "ledger.source",
      "copy.tubes",
      "ledger.tubes",
      "copy.parentVolume",
      "ledger.parentVolume",
      "copy.transferred",
      "ledger.transferred",
      "copy.remainder",
      "ledger.remainder",
      "equation",
    ],
  );
  const toggledInput = stockContracts[preset].fixtures[4].input;
  const toggledIds = fixtures
    .slots(preset, toggledInput, fixtures.theme())
    .map((slot) => {
      return slot.slotId;
    });
  assert.equal(toggledIds.includes("parent.id"), false);
  assert.equal(toggledIds.includes("aliquots.0.id"), false);
  assert.equal(toggledIds.includes("equation"), false);
});

test("specimen aliquot balance classifies shipped fixtures honestly across Classic and curated faces", () => {
  stockContracts[preset].fixtures.forEach((fixture) => {
    (["arial", "figtreeStudio", "inter", "jetbrainsMono"] as const).forEach(
      (font) => {
        const source = fixtures.theme(font);
        const report = fixtures.report(preset, fixture.input, source);
        const cjkSlot =
          font === "arial" ? undefined : CJK_ID_FIXTURES.get(fixture.id);
        if (cjkSlot) {
          assert.equal(report.ok, false, `${fixture.id}/${font}`);
          assert.ok(
            report.issues.some((issue) => {
              return (
                issue.slotId === cjkSlot &&
                issue.reason === "unsupported-sequence"
              );
            }),
            `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
          );
          assert.throws(() => {
            return fixtures.render(preset, fixture.input, source, 150);
          });
          return;
        }
        assert.equal(
          report.ok,
          true,
          `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
        );
        [0, 36, 72, 108, 150, 179].forEach((frame) => {
          assert.doesNotThrow(() => {
            return fixtures.render(preset, fixture.input, source, frame);
          });
        });
      },
    );
  });
});
