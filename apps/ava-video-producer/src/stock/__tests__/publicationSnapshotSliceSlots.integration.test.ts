/** Publication Snapshot Slice slot inventory and fixture outcomes. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { PluginTransferSnapshotLeakFixtures as fixtures } from "./PluginTransferSnapshotLeakFixtures";

const preset = "publication-snapshot-slice";

test("publication snapshot slice declares headings, publication metadata, live cells, edit, and snapshot cells", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  assert.deepEqual(
    fixtures.slots(preset, defaultInput, fixtures.theme()).map((slot) => {
      return slot.slotId;
    }),
    [
      "copy.context",
      "copy.source",
      "copy.result",
      "source.columns.0.label",
      "snapshot.columns.0.label",
      "source.columns.1.label",
      "snapshot.columns.1.label",
      "source.columns.2.label",
      "publication.label",
      "publication.revision",
      "publication.audience",
      "source.cells.0.0",
      "source.cells.0.1",
      "liveEdit.value",
      "source.cells.0.2",
      "source.cells.1.0",
      "source.cells.1.1",
      "source.cells.1.2",
      "snapshot.cells.0.0",
      "snapshot.cells.0.1",
      "snapshot.cells.1.0",
      "snapshot.cells.1.1",
    ],
  );

  const minimumInput = stockContracts[preset].fixtures[1].input;
  assert.deepEqual(
    fixtures.slots(preset, minimumInput, fixtures.theme()).map((slot) => {
      return slot.slotId;
    }),
    [
      "copy.context",
      "copy.source",
      "copy.result",
      "source.columns.0.label",
      "snapshot.columns.0.label",
      "publication.label",
      "publication.revision",
      "publication.audience",
      "source.cells.0.0",
      "liveEdit.value",
      "snapshot.cells.0.0",
    ],
  );
});

test("publication snapshot slice classifies shipped fixtures honestly across Classic and curated faces", () => {
  stockContracts[preset].fixtures.forEach((fixture) => {
    (["arial", "figtreeStudio", "inter", "jetbrainsMono"] as const).forEach(
      (font) => {
        const source = fixtures.theme(font);
        const report = fixtures.report(preset, fixture.input, source);
        const expectsPass =
          font === "arial" ||
          font === "figtreeStudio" ||
          fixture.id === "dense";
        assert.equal(
          report.ok,
          expectsPass,
          `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
        );
        if (expectsPass) {
          [0, 30, 70, 95, 117, 150, 179].forEach((frame) => {
            assert.doesNotThrow(() => {
              return fixtures.render(preset, fixture.input, source, frame);
            });
          });
        } else {
          assert.ok(
            report.issues.some((issue) => {
              return (
                issue.slotId === "publication.label" &&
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

test("publication snapshot slice shifts heading obstacles into pose-local space against descending cells", () => {
  const denseInput = stockContracts[preset].fixtures[2].input;
  const source = fixtures.theme("figtreeStudio");
  const report = fixtures.report(preset, denseInput, source);
  assert.equal(report.ok, true, JSON.stringify(report.issues));
  const headingSlot = fixtures
    .slots(preset, denseInput, source)
    .find((slot) => {
      return slot.slotId === "snapshot.columns.0.label";
    });
  assert.ok(headingSlot?.availableBounds);
  const headingBottom =
    headingSlot.availableBounds.y + headingSlot.availableBounds.height;
  assert.ok(
    headingBottom > 224 && headingBottom < 225,
    `expected frame-57 shifted heading bottom near 224.005, got ${headingBottom}`,
  );
  [57, 91, 95, 150].forEach((frame) => {
    assert.doesNotThrow(() => {
      return fixtures.render(preset, denseInput, source, frame);
    });
  });
});
