/** Shared Jig Preparation slot inventory and shipped fixture outcomes. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { PanelJigTableWeaveFixtures as fixtures } from "./PanelJigTableWeaveFixtures";

const preset = "shared-jig-preparation";

test("shared jig preparation declares action, example, collaborator, maker, and guide slots", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  assert.deepEqual(
    fixtures.slots(preset, defaultInput, fixtures.theme()).map((slot) => {
      return slot.slotId;
    }),
    [
      "labels.prepare",
      "labels.apply",
      "labels.retained",
      "labels.example",
      "collaborators.0.label",
      "collaborators.0.workpieceLabel",
      "collaborators.1.label",
      "collaborators.1.workpieceLabel",
      "makerLabel",
      "guide.label",
    ],
  );

  const minimumInput = stockContracts[preset].fixtures[1].input;
  assert.deepEqual(
    fixtures.slots(preset, minimumInput, fixtures.theme()).map((slot) => {
      return slot.slotId;
    }),
    [
      "labels.prepare",
      "labels.apply",
      "labels.retained",
      "labels.example",
      "collaborators.0.label",
      "collaborators.0.workpieceLabel",
      "makerLabel",
      "guide.label",
    ],
  );
});

test("shared jig preparation classifies shipped fixtures honestly across Classic and curated faces", () => {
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
        [0, 30, 49, 70, 90, 122, 131, 150, 179].forEach((frame) => {
          assert.doesNotThrow(() => {
            return fixtures.render(preset, fixture.input, source, frame);
          });
        });
      },
    );
  });
});
