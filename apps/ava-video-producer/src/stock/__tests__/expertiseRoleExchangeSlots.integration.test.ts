/** Expertise Role Exchange checked slot inventory and fixture outcomes. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { PermissionVolumeExpertiseRecognitionFixtures as fixtures } from "./PermissionVolumeExpertiseRecognitionFixtures";

const preset = "expertise-role-exchange";

test("expertise role exchange declares example, participant, phase, attribution, and closing slots", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  assert.deepEqual(
    fixtures.slots(preset, defaultInput, fixtures.theme()).map((slot) => {
      return slot.slotId;
    }),
    [
      "labels.example",
      "people.0.label",
      "people.0.roleLabel",
      "people.0.demonstrates",
      "people.0.learns",
      "people.1.label",
      "people.1.roleLabel",
      "people.1.demonstrates",
      "people.1.learns",
      "topics.0.active",
      "topics.1.active",
      "topics.0.attribution",
      "topics.0.expert",
      "topics.0.demonstrates",
      "topics.1.attribution",
      "topics.1.expert",
      "topics.1.demonstrates",
      "closingLabel",
    ],
  );

  const minimumInput = stockContracts[preset].fixtures[1].input;
  const minimumIds = fixtures
    .slots(preset, minimumInput, fixtures.theme())
    .map((slot) => {
      return slot.slotId;
    });
  assert.ok(
    !minimumIds.includes("people.0.roleLabel") &&
      !minimumIds.includes("people.1.roleLabel"),
    "showJobRoles: false omits participant roleLabel slots",
  );
  assert.equal(minimumIds.length, 16);
});

test("expertise role exchange admits shipped fixtures across Classic and curated faces", () => {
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
        [0, 35, 60, 88, 115, 150, 179].forEach((frame) => {
          assert.doesNotThrow(() => {
            return fixtures.render(preset, fixture.input, source, frame);
          });
        });
      },
    );
  });
});
