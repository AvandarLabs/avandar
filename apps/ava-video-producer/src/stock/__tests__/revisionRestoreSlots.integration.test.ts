/** Revision Restore slot inventory and shipped fixture outcomes. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { PriorityRejectRevisionScheduleFixtures as fixtures } from "./PriorityRejectRevisionScheduleFixtures";

const preset = "revision-restore";

test("revision restore declares headings, working lines, and conditional version labels", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  assert.deepEqual(
    fixtures.slots(preset, defaultInput, fixtures.theme()).map((slot) => {
      return slot.slotId;
    }),
    [
      "artifactLabel",
      "statusLabels.current",
      "statusLabels.history",
      "current.content.0",
      "current.content.1",
      "revisions.0.label",
      "revisions.0.content.0",
      "revisions.0.content.1",
      "revisions.1.label",
      "revisions.1.content.0",
      "revisions.1.content.1",
      "revisions.2.label",
      "revisions.2.content.0",
      "revisions.2.content.1",
    ],
  );

  const hiddenLabelsInput = stockContracts[preset].fixtures[3].input;
  assert.deepEqual(
    fixtures.slots(preset, hiddenLabelsInput, fixtures.theme()).map((slot) => {
      return slot.slotId;
    }),
    [
      "artifactLabel",
      "statusLabels.current",
      "statusLabels.history",
      "current.content.0",
      "current.content.1",
      "revisions.0.content.0",
      "revisions.0.content.1",
      "revisions.1.content.0",
      "revisions.1.content.1",
      "revisions.2.content.0",
      "revisions.2.content.1",
    ],
  );
});

test("revision restore admits every shipped fixture across Classic and curated faces", () => {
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
        [0, 36, 78, 102, 126, 150, 179].forEach((frame) => {
          assert.doesNotThrow(() => {
            return fixtures.render(preset, fixture.input, source, frame);
          });
        });
      },
    );
  });
});
