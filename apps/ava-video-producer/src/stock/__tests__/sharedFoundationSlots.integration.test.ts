/** Shared Foundation slot inventory and shipped fixture outcomes. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { SealedFoundationUncertaintyWorkFixtures as fixtures } from "./SealedFoundationUncertaintyWorkFixtures";

const preset = "shared-foundation";

test("shared foundation declares connector, both approach cards, and foundation copy slots", () => {
  stockContracts[preset].fixtures.forEach((fixture) => {
    assert.deepEqual(
      fixtures.slots(preset, fixture.input, fixtures.theme()).map((slot) => {
        return slot.slotId;
      }),
      [
        "openingConnector",
        "approaches.0.label",
        "approaches.0.distinction",
        "approaches.1.label",
        "approaches.1.distinction",
        "foundationLabel",
        "sharedPrinciple",
      ],
      fixture.id,
    );
  });
});

test("shared foundation classifies shipped fixtures honestly across Classic and curated faces", () => {
  (["arial", "figtreeStudio", "inter", "jetbrainsMono"] as const).forEach(
    (font) => {
      const source = fixtures.theme(font);
      stockContracts[preset].fixtures.forEach((fixture) => {
        const report = fixtures.report(preset, fixture.input, source);
        const shouldPass = font === "arial" || fixture.id !== "dense";
        assert.equal(
          report.ok,
          shouldPass,
          `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
        );
        if (shouldPass) {
          [18, 72, 114, 150].forEach((frame) => {
            assert.doesNotThrow(() => {
              return fixtures.render(preset, fixture.input, source, frame);
            });
          });
        } else {
          assert.ok(
            report.issues.some((issue) => {
              return issue.reason === "unsupported-sequence";
            }),
            `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
          );
        }
      });
    },
  );
});
