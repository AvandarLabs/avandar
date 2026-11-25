/** Effective Permission Grants checked slot inventory and fixture outcomes. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { PermissionVolumeExpertiseRecognitionFixtures as fixtures } from "./PermissionVolumeExpertiseRecognitionFixtures";

const preset = "effective-permission-grants";

test("effective permission grants declares headings, ranks, grants, result, and conditional verdict slots", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  assert.deepEqual(
    fixtures.slots(preset, defaultInput, fixtures.theme()).map((slot) => {
      return slot.slotId;
    }),
    [
      "labels.resource",
      "requiredRole.label",
      "restricted.notice",
      "labels.none",
      "labels.viewer",
      "labels.editor",
      "labels.admin",
      "grants.0.label",
      "grants.1.label",
      "grants.2.label",
      "result.label",
      "labels.denied",
    ],
  );

  const changedInput = stockContracts[preset].fixtures[3].input;
  const changedIds = fixtures
    .slots(preset, changedInput, fixtures.theme())
    .map((slot) => {
      return slot.slotId;
    });
  assert.ok(
    !changedIds.includes("restricted.notice"),
    "unrestricted input omits restricted.notice",
  );
  assert.ok(
    changedIds.includes("labels.allowed") &&
      !changedIds.includes("labels.denied"),
    "allowed effective role declares labels.allowed",
  );
  assert.equal(changedIds.length, 11);
});

test("effective permission grants admits shipped fixtures across Classic and curated faces", () => {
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
        [0, 24, 60, 105, 135, 150, 179].forEach((frame) => {
          assert.doesNotThrow(() => {
            return fixtures.render(preset, fixture.input, source, frame);
          });
        });
      },
    );
  });
});
