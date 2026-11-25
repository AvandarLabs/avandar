/** Contribution Weave slot inventory and shipped fixture outcomes. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { PanelJigTableWeaveFixtures as fixtures } from "./PanelJigTableWeaveFixtures";

const preset = "contribution-weave";

test("contribution weave declares warp, weft, and caption slots only when labels are shown", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  assert.deepEqual(
    fixtures.slots(preset, defaultInput, fixtures.theme()).map((slot) => {
      return slot.slotId;
    }),
    [
      "warp.0.label",
      "warp.1.label",
      "weft.0.label",
      "weft.1.label",
      "copy.result",
      "copy.example",
    ],
  );

  const minimumInput = stockContracts[preset].fixtures[1].input;
  assert.deepEqual(fixtures.slots(preset, minimumInput, fixtures.theme()), []);

  const denseInput = stockContracts[preset].fixtures[2].input;
  assert.deepEqual(
    fixtures.slots(preset, denseInput, fixtures.theme()).map((slot) => {
      return slot.slotId;
    }),
    [
      "warp.0.label",
      "warp.1.label",
      "warp.2.label",
      "weft.0.label",
      "weft.1.label",
      "weft.2.label",
      "copy.result",
      "copy.example",
    ],
  );
});

test("contribution weave classifies shipped fixtures honestly across Classic and curated faces", () => {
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
        [0, 18, 36, 60, 90, 150, 179].forEach((frame) => {
          assert.doesNotThrow(() => {
            return fixtures.render(preset, fixture.input, source, frame);
          });
        });
      },
    );
  });
});
