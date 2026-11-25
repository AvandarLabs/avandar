/** Uncertainty Unfold slot inventory and shipped fixture outcomes. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { SealedFoundationUncertaintyWorkFixtures as fixtures } from "./SealedFoundationUncertaintyWorkFixtures";

const preset = "uncertainty-unfold";

test("uncertainty unfold declares optional reference and value slots only when enabled", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  assert.deepEqual(
    fixtures.slots(preset, defaultInput, fixtures.theme()).map((slot) => {
      return slot.slotId;
    }),
    [
      "contextLabel",
      "estimate.label",
      "reference.label",
      "axis.min",
      "axis.max",
      "estimate.lower",
      "estimate.point",
      "estimate.upper",
      "axis.unit",
      "interval.label",
      "interpretation",
    ],
  );

  const minimumInput = stockContracts[preset].fixtures[1].input;
  assert.deepEqual(
    fixtures.slots(preset, minimumInput, fixtures.theme()).map((slot) => {
      return slot.slotId;
    }),
    [
      "contextLabel",
      "estimate.label",
      "axis.min",
      "axis.max",
      "axis.unit",
      "interval.label",
      "interpretation",
    ],
  );
});

test("uncertainty unfold classifies shipped fixtures honestly across Classic and curated faces", () => {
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
        [18, 60, 108, 150].forEach((frame) => {
          assert.doesNotThrow(() => {
            return fixtures.render(preset, fixture.input, source, frame);
          });
        });
      },
    );
  });
});
