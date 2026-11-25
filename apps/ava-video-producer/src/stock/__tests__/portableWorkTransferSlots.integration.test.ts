/** Portable Work Transfer slot inventory and fixture outcomes. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { PluginTransferSnapshotLeakFixtures as fixtures } from "./PluginTransferSnapshotLeakFixtures";

const preset = "portable-work-transfer";

test("portable work transfer declares captions, originals, copies, and cover manifest slots", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  assert.deepEqual(
    fixtures.slots(preset, defaultInput, fixtures.theme()).map((slot) => {
      return slot.slotId;
    }),
    [
      "tools.source",
      "tools.destination",
      "labels.originals",
      "labels.copies",
      "labels.portable",
      "labels.received",
      "labels.example",
      "ownerLabel",
      "artifacts.0.original.label",
      "artifacts.0.original.id",
      "artifacts.1.original.label",
      "artifacts.1.original.id",
      "artifacts.0.copy.label",
      "artifacts.0.copy.id",
      "artifacts.1.copy.label",
      "artifacts.1.copy.id",
      "artifacts.0.cover.label",
      "artifacts.1.cover.label",
    ],
  );

  const minimumInput = stockContracts[preset].fixtures[1].input;
  assert.deepEqual(
    fixtures.slots(preset, minimumInput, fixtures.theme()).map((slot) => {
      return slot.slotId;
    }),
    [
      "tools.source",
      "tools.destination",
      "labels.originals",
      "labels.copies",
      "labels.portable",
      "labels.pending",
      "labels.example",
      "ownerLabel",
      "artifacts.0.original.label",
      "artifacts.0.copy.label",
      "artifacts.0.cover.label",
    ],
  );
});

test("portable work transfer classifies shipped fixtures honestly across Classic and curated faces", () => {
  stockContracts[preset].fixtures.forEach((fixture) => {
    (["arial", "figtreeStudio", "inter", "jetbrainsMono"] as const).forEach(
      (font) => {
        const source = fixtures.theme(font);
        const report = fixtures.report(preset, fixture.input, source);
        const expectsPass =
          font === "arial" ||
          fixture.id === "minimum" ||
          (fixture.id === "dense" && font === "figtreeStudio");
        assert.equal(
          report.ok,
          expectsPass,
          `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
        );
        if (expectsPass) {
          [0, 50, 95, 126, 150, 179].forEach((frame) => {
            assert.doesNotThrow(() => {
              return fixtures.render(preset, fixture.input, source, frame);
            });
          });
        } else {
          assert.ok(
            report.issues.some((issue) => {
              return (
                issue.slotId === "artifacts.0.original.label" &&
                issue.reason === "height-overflow"
              );
            }),
            `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
          );
        }
      },
    );
  });
});
