/**
 * Behavioral tests for draft font-fit diagnostics, out-of-order reply gating,
 * save eligibility policy, and revision-keyed background catalog reporting.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { createCatalogFitRunner } from "./catalogFitReport/createCatalogFitRunner";
import { FontFitStatus } from "./FontFitStatus/FontFitStatus";
import type { FilmTextFitIssue } from "../showcase/textFit/filmTextFit.types";
import type {
  CatalogFitFixture,
  CatalogFitScheduler,
} from "./catalogFitReport/catalogFitReport.types";
import type {
  DraftPreviewReply,
  DraftRevisionIdentity,
} from "./FontFitStatus/FontFitStatus.types";

type ManualScheduler = {
  queue: Map<number, () => void>;
  scheduler: CatalogFitScheduler;
  flushNext: () => boolean;
};

const REV_A: DraftRevisionIdentity = {
  requestKey: "film:r1:hashA:0",
  themeHash: "hashA",
  filmFontSignature: "sigA",
};
const REV_B: DraftRevisionIdentity = {
  requestKey: "film:r2:hashB:0",
  themeHash: "hashB",
  filmFontSignature: "sigB",
};
const REV_B_FIXED: DraftRevisionIdentity = {
  requestKey: "film:r3:hashB2:0",
  themeHash: "hashB2",
  filmFontSignature: "sigB2",
};

const OVERFLOW_ISSUE: FilmTextFitIssue = {
  item: "shared-object-handoff",
  scopePath: "stock:decision-fork",
  slotId: "branches.0.condition",
  field: "input.branches.0.condition",
  fieldPath: ["input", "branches", 0, "condition"],
  tokenPath: "text.graphic.choice",
  fontId: "jetbrainsMono",
  instanceId: "400",
  reason: "word-overflow",
  message: "Text exceeds slot width",
  required: 148.5,
  available: 120,
};

const COVERAGE_ISSUE: FilmTextFitIssue = {
  item: "metric-counter",
  scopePath: "stock:metric-counter",
  slotId: "label",
  field: "input.label",
  fieldPath: ["input", "label"],
  tokenPath: "text.graphic.label",
  fontId: "figtreeStudio",
  instanceId: "500",
  reason: "missing-glyph",
  message: "Character is not in the admitted font subset",
  codePoint: 0x1f680,
};

function _makeReadyReply(
  revision: Readonly<DraftRevisionIdentity>,
  overrides: Readonly<Partial<DraftPreviewReply>> = {},
): DraftPreviewReply {
  return {
    requestKey: revision.requestKey,
    themeHash: revision.themeHash,
    filmFontSignature: revision.filmFontSignature,
    fitOk: true,
    fontsReady: true,
    ...overrides,
  };
}

function _makeFixture(
  options: Readonly<{ id: string; passes: boolean; onCheck?: () => void }>,
): CatalogFitFixture {
  return {
    id: options.id,
    label: options.id.toUpperCase(),
    check: () => {
      options.onCheck?.();
      return options.passes;
    },
  };
}

function _makeManualScheduler(): ManualScheduler {
  const queue = new Map<number, () => void>();
  let nextHandle = 1;
  return {
    queue,
    scheduler: {
      schedule: (run: () => void): number => {
        const handle = nextHandle;
        nextHandle += 1;
        queue.set(handle, run);
        return handle;
      },
      cancel: (handle: number): void => {
        queue.delete(handle);
      },
    },
    flushNext: (): boolean => {
      const first = queue.entries().next();
      if (first.done) {
        return false;
      }
      const [handle, run] = first.value;
      queue.delete(handle);
      run();
      return true;
    },
  };
}

test("late success from draft A does not hide draft B overflow diagnostic", () => {
  const initial = FontFitStatus.createDraftPreviewState(REV_A);
  const afterB = FontFitStatus.advanceDraftRevision({
    state: initial,
    revision: REV_B,
    fitIssues: [OVERFLOW_ISSUE],
  });
  const afterLateA = FontFitStatus.receiveDraftReply({
    state: afterB,
    reply: _makeReadyReply(REV_A),
  });
  const status = FontFitStatus.getDraftFitStatus(afterLateA);
  assert.equal(status.status, "fit-failed");
  assert.equal(status.diagnostics.length, 1);
  assert.equal(status.diagnostics[0].item, "shared-object-handoff");
  assert.equal(status.diagnostics[0].field, "input.branches.0.condition");
  assert.equal(status.diagnostics[0].slotId, "branches.0.condition");
  assert.match(status.diagnostics[0].face, /JetBrains Mono.*400/);
  assert.match(status.diagnostics[0].detail, /148\.5.*120/);
});

test("late success from draft A labels previous frame stale and blocks download", () => {
  const initial = FontFitStatus.createDraftPreviewState(REV_A);
  const afterB = FontFitStatus.advanceDraftRevision({
    state: initial,
    revision: REV_B,
    fitIssues: [OVERFLOW_ISSUE],
  });
  const afterLateA = FontFitStatus.receiveDraftReply({
    state: afterB,
    reply: _makeReadyReply(REV_A),
  });
  const status = FontFitStatus.getDraftFitStatus(afterLateA);
  assert.equal(status.isPreviewStale, true);
  assert.equal(status.canDownload, false);
  assert.equal(status.acknowledgedRevision, undefined);
});

test("coverage failure diagnostic names offending face and unsupported code point", () => {
  const formatted = FontFitStatus.formatFitDiagnostic(COVERAGE_ISSUE);
  assert.equal(formatted.item, "metric-counter");
  assert.equal(formatted.field, "input.label");
  assert.equal(formatted.slotId, "label");
  assert.match(formatted.face, /Figtree Studio.*500/);
  assert.match(formatted.detail, /U\+1F680/);
});

test("download stays disabled until revision, hash, signature, fit, and fonts all match", () => {
  const base = FontFitStatus.advanceDraftRevision({
    state: FontFitStatus.createDraftPreviewState(REV_A),
    revision: REV_B_FIXED,
  });
  const incompleteReplies = [
    _makeReadyReply(REV_B_FIXED, { requestKey: "film:stale:0" }),
    _makeReadyReply(REV_B_FIXED, { themeHash: "wrongHash" }),
    _makeReadyReply(REV_B_FIXED, { filmFontSignature: "wrongSig" }),
    _makeReadyReply(REV_B_FIXED, { fitOk: false }),
    _makeReadyReply(REV_B_FIXED, { fontsReady: false }),
  ];
  incompleteReplies.forEach((reply) => {
    const state = FontFitStatus.receiveDraftReply({ state: base, reply });
    assert.equal(FontFitStatus.getDraftFitStatus(state).canDownload, false);
  });
  const readyState = FontFitStatus.receiveDraftReply({
    state: base,
    reply: _makeReadyReply(REV_B_FIXED),
  });
  const readyStatus = FontFitStatus.getDraftFitStatus(readyState);
  assert.equal(readyStatus.canDownload, true);
  assert.equal(readyStatus.isPreviewStale, false);
  assert.deepEqual(readyStatus.acknowledgedRevision, REV_B_FIXED);
});

test("capability-invalid themes refuse save", () => {
  const capabilityBlocked = FontFitStatus.getThemeSavePolicy({
    hasCapabilityIssues: true,
    currentItemFitIssues: [],
    catalogFailedCount: 0,
  });
  assert.equal(capabilityBlocked.canSave, false);
  assert.equal(capabilityBlocked.blockReason, "capability-invalid");
});

test("content-fit-only errors warn on save while allowing save", () => {
  const fitWarned = FontFitStatus.getThemeSavePolicy({
    hasCapabilityIssues: false,
    currentItemFitIssues: [OVERFLOW_ISSUE],
    catalogFailedCount: 2,
  });
  assert.equal(fitWarned.canSave, true);
  assert.equal(fitWarned.hasFitWarning, true);
  assert.match(fitWarned.warningMessage ?? "", /fit|overflow|blocked/i);
});

test("background catalog report tracks checked, pending, and failed fixture counts", () => {
  const manual = _makeManualScheduler();
  const updates: Array<{ checked: number; pending: number; failed: number }> =
    [];
  const runner = createCatalogFitRunner({
    chunkSize: 2,
    scheduler: manual.scheduler,
    onUpdate: (snapshot) => {
      updates.push({
        checked: snapshot.checked,
        pending: snapshot.pending,
        failed: snapshot.failed,
      });
    },
  });
  const started = runner.start({
    revision: "rev-1",
    fixtures: [
      _makeFixture({ id: "a", passes: true }),
      _makeFixture({ id: "b", passes: false }),
      _makeFixture({ id: "c", passes: true }),
    ],
  });
  assert.deepEqual(
    {
      checked: started.checked,
      pending: started.pending,
      failed: started.failed,
    },
    { checked: 0, pending: 3, failed: 0 },
  );
  assert.equal(manual.flushNext(), true);
  assert.deepEqual(updates.at(-1), { checked: 2, pending: 1, failed: 1 });
  assert.equal(manual.flushNext(), true);
  assert.deepEqual(updates.at(-1), { checked: 3, pending: 0, failed: 1 });
  assert.equal(runner.getSnapshot().isComplete, true);
});

test("background catalog report cancels superseded revisions and removes stale jobs", () => {
  const manual = _makeManualScheduler();
  const seenRevisions: string[] = [];
  let staleChecksRun = 0;
  const onStale = () => {
    staleChecksRun += 1;
  };
  const runner = createCatalogFitRunner({
    chunkSize: 1,
    scheduler: manual.scheduler,
    onUpdate: (snapshot) => {
      seenRevisions.push(snapshot.revision);
    },
  });
  runner.start({
    revision: "rev-old",
    fixtures: [
      _makeFixture({ id: "old-1", passes: false, onCheck: onStale }),
      _makeFixture({ id: "old-2", passes: false, onCheck: onStale }),
    ],
  });
  assert.equal(manual.queue.size, 1);
  runner.start({
    revision: "rev-new",
    fixtures: [_makeFixture({ id: "new-1", passes: true })],
  });
  assert.equal(manual.queue.size, 1);
  assert.equal(runner.getPendingJobCount(), 1);
  assert.equal(manual.flushNext(), true);
  assert.equal(staleChecksRun, 0);
  assert.deepEqual(seenRevisions, ["rev-new"]);
  assert.equal(runner.getSnapshot().failed, 0);
  assert.equal(runner.getPendingJobCount(), 0);
});
