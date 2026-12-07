/** Atomic Outbox Commit face, latch, corner, progress bar, stamp, clearance. */
import assert from "node:assert/strict";
import test from "node:test";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { OutboxCacheDriftFixtures as fixtures } from "./OutboxCacheDriftFixtures";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "atomic-outbox-commit";

function _patchSemantic(
  semantic: Record<string, unknown>,
  font = "figtreeStudio",
  lineHeight = 1.5,
) {
  return getScopedVideoThemeSource({
    outer: getChartSource(font, lineHeight),
    inner: { patches: [{ other: { video: { semantic } } }] },
  });
}

function _hasIssue(
  report: TextFitReport,
  slotId: string,
  reason: string,
): boolean {
  return report.issues.some((issue) => {
    return issue.slotId === slotId && issue.reason === reason;
  });
}

function _getBounds(
  input: unknown,
  source: ReturnType<typeof _patchSemantic>,
  slotId: string,
) {
  const slot = fixtures.slots(preset, input, source).find((candidate) => {
    return candidate.slotId === slotId;
  });
  assert.ok(slot?.availableBounds, slotId);
  return slot.availableBounds;
}

test("atomic outbox commit admits JetBrains Mono and rejects Figtree on the same literal ticket width boundary", () => {
  const base = stockContracts[preset].defaultInput;
  const boundaryInput = {
    ...base,
    change: {
      ...base.change,
      after: "W".repeat(24),
    },
  };
  const dataSizePatch = {
    text: { graphic: { data: { size: 15, weight: "700" } } },
  };
  const monoSource = _patchSemantic(dataSizePatch, "jetbrainsMono");
  const figtreeSource = _patchSemantic(dataSizePatch, "figtreeStudio");
  const monoReport = fixtures.report(preset, boundaryInput, monoSource);
  assert.equal(monoReport.ok, true, JSON.stringify(monoReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, boundaryInput, monoSource, 150);
  });
  const figtreeReport = fixtures.report(preset, boundaryInput, figtreeSource);
  assert.equal(figtreeReport.ok, false);
  assert.ok(
    _hasIssue(figtreeReport, "change.after.ticket", "word-overflow"),
    JSON.stringify(figtreeReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, figtreeSource, 150);
  }, /change\.after\.ticket/);
});

test("atomic outbox commit enforces latch handle, latch bar, and proposal progress-bar stroke clearances", () => {
  const base = stockContracts[preset].defaultInput;
  const wideRecordInput = {
    ...base,
    change: {
      ...base.change,
      recordLabel: "W".repeat(28),
    },
  };
  const thickHandle = _patchSemantic({ stroke: { emphasis: 12, scale: 3 } });
  const thickHandleReport = fixtures.report(
    preset,
    wideRecordInput,
    thickHandle,
  );
  assert.equal(thickHandleReport.ok, false);
  assert.ok(
    _hasIssue(thickHandleReport, "change.recordLabel", "height-overflow"),
    JSON.stringify(thickHandleReport.issues),
  );

  const descenderRecordInput = {
    ...base,
    change: { ...base.change, recordLabel: "Sync group" },
  };
  const thickLatchBar = _patchSemantic({
    stroke: { heavy: 12, scale: 3 },
    text: { graphic: { data: { stroke: 6 } } },
  });
  const latchReport = fixtures.report(
    preset,
    descenderRecordInput,
    thickLatchBar,
  );
  assert.equal(latchReport.ok, false);
  assert.ok(
    _hasIssue(latchReport, "change.recordLabel", "height-overflow") &&
      _hasIssue(latchReport, "labels.local", "height-overflow") &&
      _hasIssue(latchReport, "labels.outbox", "height-overflow"),
    JSON.stringify(latchReport.issues),
  );

  const thickProgress = _patchSemantic({ stroke: { default: 12, scale: 3 } });
  const progressReport = fixtures.report(preset, base, thickProgress);
  assert.equal(progressReport.ok, false);
  assert.ok(
    _hasIssue(progressReport, "proposal.local.after", "height-overflow") &&
      _hasIssue(progressReport, "proposal.journal.after", "height-overflow"),
    JSON.stringify(progressReport.issues),
  );
});

test("atomic outbox commit applies additive rounded-corner insets on proposal sheets and enclosure bottom", () => {
  const base = stockContracts[preset].defaultInput;
  const cornerInput = {
    ...base,
    change: {
      ...base.change,
      id: "W".repeat(16),
      after: "W".repeat(22),
    },
    outcome: "abort" as const,
  };
  const roundedPatch = {
    corner: { chip: 36, cell: 36, scale: 3 },
    text: { graphic: { data: { size: 12, weight: "700" } } },
  };
  const squarePatch = {
    corner: { chip: 0, cell: 0, scale: 0 },
    text: { graphic: { data: { size: 12, weight: "700" } } },
  };
  const roundedSource = _patchSemantic(roundedPatch, "inter");
  const squareSource = _patchSemantic(squarePatch, "inter");
  const roundedPending = _getBounds(
    cornerInput,
    roundedSource,
    "proposal.local.pending",
  );
  const squarePending = _getBounds(
    cornerInput,
    squareSource,
    "proposal.local.pending",
  );
  assert.ok(roundedPending.x > squarePending.x);

  const roundedJournalId = _getBounds(
    cornerInput,
    roundedSource,
    "proposal.journal.id",
  );
  const squareJournalId = _getBounds(
    cornerInput,
    squareSource,
    "proposal.journal.id",
  );
  assert.ok(
    roundedJournalId.x + roundedJournalId.width <
      squareJournalId.x + squareJournalId.width,
  );
});

test("atomic outbox commit enforces commit stamp and outcome withdrawal clearances against proposal.journal.id", () => {
  const base = stockContracts[preset].defaultInput;
  const wideIdInput = {
    ...base,
    change: { ...base.change, id: "W".repeat(16) },
    labels: { ...base.labels, committed: "W".repeat(26) },
  };
  const largeIdPatch = {
    text: {
      graphic: { data: { size: 18, weight: "700", letterSpacing: 0.4 } },
    },
  };
  const commitReport = fixtures.report(
    preset,
    wideIdInput,
    _patchSemantic(largeIdPatch, "inter"),
  );
  assert.equal(commitReport.ok, false);
  assert.ok(
    _hasIssue(commitReport, "proposal.journal.id", "word-overflow"),
    JSON.stringify(commitReport.issues),
  );
  const interSource = _patchSemantic({}, "inter");
  const commitJournalId = _getBounds(
    wideIdInput,
    interSource,
    "proposal.journal.id",
  );
  const abortJournalId = _getBounds(
    { ...wideIdInput, outcome: "abort" as const },
    interSource,
    "proposal.journal.id",
  );
  assert.ok(
    commitJournalId.x + commitJournalId.width <
      abortJournalId.x + abortJournalId.width,
  );

  const withdrawalInput = {
    ...base,
    change: { ...base.change, id: "g\n" },
    labels: { ...base.labels, committed: "W".repeat(26) },
  };
  const tallIdTheme = _patchSemantic(
    { text: { graphic: { data: { size: 30, stroke: 6 } } } },
    "inter",
  );
  const withdrawalReport = fixtures.report(
    preset,
    withdrawalInput,
    tallIdTheme,
  );
  assert.equal(withdrawalReport.ok, false);
  assert.ok(
    _hasIssue(withdrawalReport, "proposal.journal.id", "height-overflow") &&
      _hasIssue(withdrawalReport, "labels.committed", "height-overflow"),
    JSON.stringify(withdrawalReport.issues),
  );
});

test("atomic outbox commit keeps transitive left-column vertical clearance across whitespace copy and empty before value", () => {
  const base = stockContracts[preset].defaultInput;
  const emptyBeforeInput = {
    ...base,
    outcome: "abort" as const,
    change: { ...base.change, before: "" },
    copy: {
      ...base.copy,
      before: `${"W".repeat(12)} ${"W".repeat(12)} ${"W".repeat(10)}`,
    },
  };
  const tallLines = _patchSemantic(
    { text: { graphic: { data: { weight: "700", letterSpacing: 0.4 } } } },
    "inter",
    4.5,
  );
  const beforeReport = fixtures.report(preset, emptyBeforeInput, tallLines);
  assert.equal(beforeReport.ok, false);
  assert.ok(
    _hasIssue(beforeReport, "copy.before", "height-overflow") &&
      _hasIssue(beforeReport, "change.id.local", "height-overflow"),
    JSON.stringify(beforeReport.issues),
  );
  const tightenedCopy = _getBounds(emptyBeforeInput, tallLines, "copy.before");
  assert.ok(tightenedCopy.y + tightenedCopy.height < 350);

  const skipTwoInput = {
    ...base,
    outcome: "abort" as const,
    change: { ...base.change, before: "" },
    labels: {
      ...base.labels,
      local: `${"W".repeat(8)} ${"W".repeat(8)} ${"W".repeat(8)}`,
    },
    copy: { ...base.copy, before: " " },
  };
  const tallerLocal = _patchSemantic(
    { text: { graphic: { data: { weight: "700", letterSpacing: 0.4 } } } },
    "inter",
    5.5,
  );
  const skipTwoReport = fixtures.report(preset, skipTwoInput, tallerLocal);
  assert.equal(skipTwoReport.ok, false);
  assert.ok(
    _hasIssue(skipTwoReport, "labels.local", "height-overflow") &&
      _hasIssue(skipTwoReport, "change.id.local", "height-overflow"),
    JSON.stringify(skipTwoReport.issues),
  );
});

test("atomic outbox commit rejects progress-bar stroke collisions with proposal.journal.id and withdrawn outcome labels", () => {
  const base = stockContracts[preset].defaultInput;
  const journalIdInput = {
    ...base,
    change: { ...base.change, id: "EDIT", after: "" },
  };
  const thickBar = _patchSemantic({
    stroke: { default: 12, scale: 3 },
    text: { graphic: { data: { size: 18 } } },
  });
  const journalReport = fixtures.report(preset, journalIdInput, thickBar);
  assert.equal(journalReport.ok, false);
  assert.ok(
    _hasIssue(journalReport, "proposal.journal.id", "height-overflow"),
    JSON.stringify(journalReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, journalIdInput, thickBar, 80);
  }, /proposal\.journal\.id/);

  const withdrawnOutcomeInput = {
    ...base,
    outcome: "abort" as const,
    showIdentifier: false,
    change: { id: "edit-a", recordLabel: "", before: " ", after: "" },
    labels: {
      local: " ",
      outbox: " ",
      pending: " ",
      committed: "Both committed",
      aborted: "\u00C5",
    },
    copy: { context: " ", before: " ", after: " " },
  };
  const thickWithdrawnBar = _patchSemantic({
    stroke: { default: 12, scale: 3 },
    text: { graphic: { data: { stroke: 36 } } },
  });
  const outcomeReport = fixtures.report(
    preset,
    withdrawnOutcomeInput,
    thickWithdrawnBar,
  );
  assert.equal(outcomeReport.ok, false);
  assert.ok(
    _hasIssue(outcomeReport, "labels.aborted", "height-overflow"),
    JSON.stringify(outcomeReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(
      preset,
      withdrawnOutcomeInput,
      thickWithdrawnBar,
      138,
    );
  }, /labels\.aborted/);
});

test("atomic outbox commit rejects OutboxEnclosure rounded corners slicing through proposal text", () => {
  const base = stockContracts[preset].defaultInput;
  const roundedEnclosureInput = {
    ...base,
    outcome: "abort" as const,
    showIdentifier: false,
    change: { ...base.change, before: "", after: "Count 3" },
    labels: { ...base.labels, local: " ", outbox: " " },
    copy: { ...base.copy, before: " " },
  };
  const roundedEnclosure = _patchSemantic({ corner: { cell: 180, scale: 1 } });
  const report = fixtures.report(
    preset,
    roundedEnclosureInput,
    roundedEnclosure,
  );
  assert.equal(report.ok, false);
  assert.ok(
    _hasIssue(report, "proposal.local.after", "word-overflow"),
    JSON.stringify(report.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, roundedEnclosureInput, roundedEnclosure, 80);
  }, /proposal\.local\.after/);
});
