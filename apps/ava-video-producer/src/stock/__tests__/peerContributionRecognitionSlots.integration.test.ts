/** Peer Contribution Recognition slot inventory and fixture outcomes. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { PermissionVolumeExpertiseRecognitionFixtures as fixtures } from "./PermissionVolumeExpertiseRecognitionFixtures";

const preset = "peer-contribution-recognition";

test("peer contribution recognition declares footer, people, acknowledgment, contribution, and conditional author slots", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  assert.deepEqual(
    fixtures.slots(preset, defaultInput, fixtures.theme()).map((slot) => {
      return slot.slotId;
    }),
    [
      "exampleLabel",
      "people.contributor",
      "people.colleague",
      "acknowledgment.text",
      "contributions.0.label",
      "contributions.0.author",
    ],
  );

  const changedInput = stockContracts[preset].fixtures[3].input;
  const changedIds = fixtures
    .slots(preset, changedInput, fixtures.theme())
    .map((slot) => {
      return slot.slotId;
    });
  assert.ok(
    !changedIds.includes("contributions.0.author") &&
      changedIds.includes("contributions.1.author"),
    "showAuthorshipTab: false retains authorship only beneath the focused contribution",
  );
  assert.equal(changedIds.length, 7);
});

test("peer contribution recognition admits shipped fixtures across Classic and curated faces", () => {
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
        [0, 24, 60, 89, 120, 150, 179].forEach((frame) => {
          assert.doesNotThrow(() => {
            return fixtures.render(preset, fixture.input, source, frame);
          });
        });
      },
    );
  });
});
