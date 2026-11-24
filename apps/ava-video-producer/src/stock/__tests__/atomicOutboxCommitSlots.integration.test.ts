/** Atomic Outbox Commit checked text slot inventory and fixture checks. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { OutboxCacheDriftFixtures as fixtures } from "./OutboxCacheDriftFixtures";

const preset = "atomic-outbox-commit";

test("atomic outbox commit declares captions, durable values, ticket, and proposal slots across outcomes and identifier toggles", () => {
  const input = stockContracts[preset].defaultInput;
  assert.deepEqual(
    fixtures.slots(preset, input).map((slot) => {
      return slot.slotId;
    }),
    [
      "copy.context",
      "change.recordLabel",
      "labels.local",
      "labels.outbox",
      "labels.committed",
      "copy.before",
      "copy.after",
      "change.before",
      "change.after.local",
      "change.id.local",
      "ticket.pendingLabel",
      "change.after.ticket",
      "change.id.ticket",
      "proposal.local.pending",
      "proposal.local.after",
      "proposal.journal.pending",
      "proposal.journal.after",
      "proposal.journal.id",
    ],
  );
  const abortedNoId = {
    ...input,
    outcome: "abort" as const,
    showIdentifier: false,
  };
  assert.deepEqual(
    fixtures.slots(preset, abortedNoId).map((slot) => {
      return slot.slotId;
    }),
    [
      "copy.context",
      "change.recordLabel",
      "labels.local",
      "labels.outbox",
      "labels.aborted",
      "copy.before",
      "change.before",
      "proposal.local.pending",
      "proposal.local.after",
      "proposal.journal.pending",
      "proposal.journal.after",
    ],
  );
});

test("atomic outbox commit classifies all shipped fixtures honestly across Classic and curated faces", () => {
  const curatedFonts = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
  stockContracts[preset].fixtures.forEach((fixture) => {
    const classicSource = getChartSource("arial");
    const classicReport = fixtures.report(preset, fixture.input, classicSource);
    assert.equal(
      classicReport.ok,
      true,
      `${fixture.id}/arial:${JSON.stringify(classicReport.issues)}`,
    );
    [0, 24, 56, 111, 138, 150, 179].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, fixture.input, classicSource, frame);
      });
    });
    curatedFonts.forEach((font) => {
      const source = getChartSource(font);
      const report = fixtures.report(preset, fixture.input, source);
      assert.equal(
        report.ok,
        true,
        `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
      );
      const markup = fixtures.render(preset, fixture.input, source, 150);
      assert.ok(markup.includes("<text"));
    });
  });
});
