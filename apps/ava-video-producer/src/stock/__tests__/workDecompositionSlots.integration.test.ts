/** Work Decomposition slot inventory and shipped fixture outcomes. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { SealedFoundationUncertaintyWorkFixtures as fixtures } from "./SealedFoundationUncertaintyWorkFixtures";

const preset = "work-decomposition";

test("work decomposition declares piece effort and total effort slots only when shown", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  assert.deepEqual(
    fixtures.slots(preset, defaultInput, fixtures.theme()).map((slot) => {
      return slot.slotId;
    }),
    [
      "parentLabel",
      "workItems.0.label",
      "workItems.0.effort",
      "workItems.1.label",
      "workItems.1.effort",
      "workItems.2.label",
      "workItems.2.effort",
      "groupingLabel",
      "unitLabel",
      "totalEffort",
    ],
  );

  const minimumInput = stockContracts[preset].fixtures[1].input;
  assert.deepEqual(
    fixtures.slots(preset, minimumInput, fixtures.theme()).map((slot) => {
      return slot.slotId;
    }),
    [
      "parentLabel",
      "workItems.0.label",
      "workItems.1.label",
      "workItems.2.label",
      "groupingLabel",
      "unitLabel",
    ],
  );

  const denseInput = stockContracts[preset].fixtures[2].input;
  assert.equal(fixtures.slots(preset, denseInput, fixtures.theme()).length, 16);
});

test("work decomposition classifies shipped fixtures honestly across Classic and curated faces", () => {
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
        [24, 86, 124, 150].forEach((frame) => {
          assert.doesNotThrow(() => {
            return fixtures.render(preset, fixture.input, source, frame);
          });
        });
      },
    );
  });
});
