/**
 * Behavioral tests for draft font-fit diagnostics, out-of-order reply gating,
 * save eligibility policy, and revision-keyed background catalog reporting.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { noop } from "@avandar/utils";
import { makeCompositionThemeStateFromReplies } from "../../continuity/gallery/CompositionViewer/useCompositionTheme/makeCompositionThemeStateFromReplies";
import { mergeCompositionAcknowledgement } from "../../continuity/gallery/CompositionViewer/useCompositionTheme/receiveCompositionPlayerReply";
import { BUILT_IN_VIDEO_THEMES } from "../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { createCatalogFitRunner } from "../catalogFitReport/createCatalogFitRunner";
import { DraftThemeResolution } from "../DraftThemeResolution/DraftThemeResolution";
import { FontFitStatus } from "../FontFitStatus/FontFitStatus";
import { EMPTY_THEME_DRAFT } from "../ThemeDrafts/ThemeDrafts";
import { getFitIssuesForTokenRow } from "../TokenRow/getFitIssuesForTokenRow";
import { TokenRows } from "../TokenRows/TokenRows";
import type { ReceivedThemeAcknowledgement } from "../../continuity/gallery/CompositionViewer/ThemeExportState/ThemeExportState";
import type {
  DraftRevisionIdentity,
  PlayerReplies,
} from "../../continuity/gallery/CompositionViewer/useCompositionTheme/useCompositionTheme.types";
import type { FilmTextFitIssue } from "../../showcase/textFit/filmTextFit.types";
import type {
  CatalogFitFixture,
  CatalogFitScheduler,
} from "../catalogFitReport/catalogFitReport.types";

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

function _makeReadyAcknowledgement(
  revision: Readonly<DraftRevisionIdentity>,
  overrides: Readonly<Partial<ReceivedThemeAcknowledgement>> = {},
): ReceivedThemeAcknowledgement {
  return {
    requestKey: revision.requestKey,
    hash: revision.themeHash,
    issues: [],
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
    presetId: options.id,
    fixtureId: "default",
    check: () => {
      options.onCheck?.();
      return options.passes ? [] : [OVERFLOW_ISSUE];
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
  const failedB = mergeCompositionAcknowledgement({
    current: { id: "film", currentRevision: REV_B, paths: [] },
    acknowledgement: {
      requestKey: REV_B.requestKey,
      issues: [{ path: "", message: "text-fit-failed" }],
      filmFontSignature: REV_B.filmFontSignature,
      fitIssues: [OVERFLOW_ISSUE],
    },
  });
  const afterLateA = mergeCompositionAcknowledgement({
    current: failedB,
    acknowledgement: _makeReadyAcknowledgement(REV_A),
  });
  const state = makeCompositionThemeStateFromReplies({
    isScene: false,
    hasDraftIssues: false,
    expectedHash: REV_B.themeHash,
    expectedFilmFontSignature: REV_B.filmFontSignature,
    requestKey: REV_B.requestKey,
    isTimedOut: false,
    replies: afterLateA,
    retry: noop,
  });
  assert.deepEqual(state.exportState, {
    kind: "refused",
    reason: "text-fit-failed",
  });
  assert.equal(state.fitIssues.length, 1);
  const formatted = FontFitStatus.formatFitDiagnostic(state.fitIssues[0]);
  assert.equal(formatted.item, "shared-object-handoff");
  assert.equal(formatted.field, "input.branches.0.condition");
  assert.equal(formatted.slotId, "branches.0.condition");
  assert.match(formatted.face, /JetBrains Mono.*400/);
  assert.match(formatted.detail, /148\.5.*120/);
});

test("late success from draft A labels previous frame stale and blocks download", () => {
  const failedB = mergeCompositionAcknowledgement({
    current: { id: "film", currentRevision: REV_B, paths: [] },
    acknowledgement: {
      requestKey: REV_B.requestKey,
      issues: [{ path: "", message: "text-fit-failed" }],
      filmFontSignature: REV_B.filmFontSignature,
      fitIssues: [OVERFLOW_ISSUE],
    },
  });
  const afterLateA = mergeCompositionAcknowledgement({
    current: failedB,
    acknowledgement: _makeReadyAcknowledgement(REV_A),
  });
  const state = makeCompositionThemeStateFromReplies({
    isScene: false,
    hasDraftIssues: false,
    expectedHash: REV_B.themeHash,
    expectedFilmFontSignature: REV_B.filmFontSignature,
    requestKey: REV_B.requestKey,
    isTimedOut: false,
    replies: afterLateA,
    retry: noop,
  });
  assert.equal(state.isPreviewStale, true);
  assert.notEqual(state.exportState.kind, "ready");
  assert.equal(state.acknowledgedIdentity, undefined);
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
  const base: PlayerReplies = {
    id: "film",
    currentRevision: REV_B_FIXED,
    paths: [],
  };
  const incompleteReplies = [
    _makeReadyAcknowledgement(REV_B_FIXED, { requestKey: "film:stale:0" }),
    _makeReadyAcknowledgement(REV_B_FIXED, { hash: "wrongHash" }),
    _makeReadyAcknowledgement(REV_B_FIXED, { filmFontSignature: "wrongSig" }),
    _makeReadyAcknowledgement(REV_B_FIXED, { fitOk: false }),
    _makeReadyAcknowledgement(REV_B_FIXED, { fontsReady: false }),
  ];
  incompleteReplies.forEach((acknowledgement) => {
    const replies = mergeCompositionAcknowledgement({
      current: base,
      acknowledgement,
    });
    const state = makeCompositionThemeStateFromReplies({
      isScene: false,
      hasDraftIssues: false,
      expectedHash: REV_B_FIXED.themeHash,
      expectedFilmFontSignature: REV_B_FIXED.filmFontSignature,
      requestKey: REV_B_FIXED.requestKey,
      isTimedOut: false,
      replies,
      retry: noop,
    });
    assert.notEqual(state.exportState.kind, "ready");
  });
  const readyReplies = mergeCompositionAcknowledgement({
    current: base,
    acknowledgement: _makeReadyAcknowledgement(REV_B_FIXED),
  });
  const readyState = makeCompositionThemeStateFromReplies({
    isScene: false,
    hasDraftIssues: false,
    expectedHash: REV_B_FIXED.themeHash,
    expectedFilmFontSignature: REV_B_FIXED.filmFontSignature,
    requestKey: REV_B_FIXED.requestKey,
    isTimedOut: false,
    replies: readyReplies,
    retry: noop,
  });
  assert.deepEqual(readyState.exportState, { kind: "ready" });
  assert.equal(readyState.isPreviewStale, false);
  assert.deepEqual(readyState.acknowledgedIdentity, {
    hash: REV_B_FIXED.themeHash,
    filmFontSignature: REV_B_FIXED.filmFontSignature,
    requestKey: REV_B_FIXED.requestKey,
  });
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

test("formatFitDiagnostic explains what went wrong, why, and how to fix line-overlap, overflow, and missing characters in plain language", () => {
  const lineOverlap = FontFitStatus.formatFitDiagnostic({
    ...OVERFLOW_ISSUE,
    tokenPath: "text.graphic.label",
    reason: "line-overlap",
    message: "line-overlap (jetbrainsMono/400)",
    required: 18.5,
    available: 18.2,
  });
  assert.match(lineOverlap.headline, /too tight|line/i);
  assert.match(lineOverlap.why, /18\.5.*18\.2/);
  assert.match(lineOverlap.howToFix, /compact font|line height/i);

  const overflow = FontFitStatus.formatFitDiagnostic(OVERFLOW_ISSUE);
  assert.match(overflow.headline, /too wide|fit/i);
  assert.match(overflow.howToFix, /narrower font|text size|shorten/i);

  const coverage = FontFitStatus.formatFitDiagnostic(COVERAGE_ISSUE);
  assert.match(coverage.headline, /missing a character/i);
  assert.match(coverage.howToFix, /font|remove/i);
});

test("catalog summary and save warning use plain non-engineering copy without fixture or pre-tested jargon", () => {
  const pendingSummary = FontFitStatus.formatCatalogSummary({
    revision: "r1",
    total: 100,
    checked: 40,
    pending: 60,
    failed: 3,
    failedIds: ["a", "b", "c"],
    failedExamples: [],
    isComplete: false,
  });
  assert.doesNotMatch(
    pendingSummary,
    /shipped|fixture|arbitrary user content|pre-tested/i,
  );
  assert.match(pendingSummary, /40 of 100/);

  const doneSummary = FontFitStatus.formatCatalogSummary({
    revision: "r1",
    total: 100,
    checked: 100,
    pending: 0,
    failed: 4,
    failedIds: ["a", "b", "c", "d"],
    failedExamples: [],
    isComplete: true,
  });
  assert.doesNotMatch(
    doneSummary,
    /shipped|fixture|arbitrary user content|pre-tested/i,
  );
  assert.match(doneSummary, /96 of 100/);
  assert.match(doneSummary, /4/);

  const warning = FontFitStatus.getThemeSavePolicy({
    hasCapabilityIssues: false,
    currentItemFitIssues: [OVERFLOW_ISSUE],
    catalogFailedCount: 4,
  });
  assert.doesNotMatch(warning.warningMessage ?? "", /fixture|coverage/i);
  assert.match(
    warning.warningMessage ?? "",
    /^Text won't fit in 4 built-in animation examples\./,
  );
  assert.match(warning.warningMessage ?? "", /save this theme/i);
});

test("getFitIssuesForTokenRow highlights both the offending text style and its linked Look-and-feel font picker row", () => {
  const resolved = DraftThemeResolution.makeDraftThemeResultFromDraft({
    library: BUILT_IN_VIDEO_THEMES,
    themeId: "figtree-studio",
    draft: EMPTY_THEME_DRAFT,
    scope: { kind: "theme" },
  });
  assert.equal(resolved.ok, true);
  if (!resolved.ok) {
    return;
  }
  const rows = TokenRows.listTokenRows({
    library: BUILT_IN_VIDEO_THEMES,
    themeId: "figtree-studio",
    draft: EMPTY_THEME_DRAFT,
    scope: { kind: "theme" },
    merged: resolved.merged,
    theme: resolved.theme,
  });
  const fitIssues: FilmTextFitIssue[] = [
    {
      ...OVERFLOW_ISSUE,
      tokenPath: "text.graphic.eyebrow",
      reason: "line-overlap",
      required: 18.5,
      available: 18.2,
    },
    {
      ...OVERFLOW_ISSUE,
      slotId: "nodes.0.label",
      field: "input.nodes.0.label",
      tokenPath: "text.graphic.label",
      reason: "line-overlap",
      required: 23.8,
      available: 23.4,
    },
  ];
  const primaryRow = rows.find((row) => {
    return row.path === "atomic.fontFamily.primary";
  })!;
  const codeRow = rows.find((row) => {
    return row.path === "atomic.fontFamily.code";
  })!;
  const labelRow = rows.find((row) => {
    return row.path === "text.graphic.label";
  })!;
  const primaryGuidance = getFitIssuesForTokenRow({
    row: primaryRow,
    rows,
    fitIssues,
  });
  assert.ok(primaryGuidance);
  assert.equal(primaryGuidance.issueCount, 2);
  assert.match(primaryGuidance.howToFix, /compact font|line height/i);
  assert.equal(
    getFitIssuesForTokenRow({ row: codeRow, rows, fitIssues }),
    undefined,
  );
  const catalogGuidance = getFitIssuesForTokenRow({
    row: labelRow,
    rows,
    fitIssues: [
      {
        ...OVERFLOW_ISSUE,
        item: "decision-fork",
        tokenPath: "text.graphic.label",
      },
    ],
    currentItemId: "network-graph",
  });
  assert.match(catalogGuidance?.summary ?? "", /Choose one branch/);
  assert.doesNotMatch(catalogGuidance?.summary ?? "", /this animation/);
  const labelGuidance = getFitIssuesForTokenRow({
    row: labelRow,
    rows,
    fitIssues,
  });
  assert.ok(labelGuidance);
  assert.equal(labelGuidance.issueCount, 1);
  assert.match(labelGuidance.howToFix, /line height|font/i);
});

test("catalog snapshot retains at most three issues per failing example", () => {
  const manual = _makeManualScheduler();
  const runner = createCatalogFitRunner({
    scheduler: manual.scheduler,
    onUpdate: () => {},
  });
  runner.start({
    revision: "evidence",
    fixtures: [
      {
        id: "motion:default",
        presetId: "motion",
        fixtureId: "default",
        label: "Motion (default)",
        check: () => {
          return [
            OVERFLOW_ISSUE,
            OVERFLOW_ISSUE,
            OVERFLOW_ISSUE,
            OVERFLOW_ISSUE,
          ];
        },
      },
    ],
  });
  manual.flushNext();
  assert.equal(runner.getSnapshot().failedExamples[0]?.issues.length, 3);
});

test("catalog-only warning directs the user to examples", () => {
  const policy = FontFitStatus.getThemeSavePolicy({
    hasCapabilityIssues: false,
    currentItemFitIssues: [],
    catalogFailedCount: 2,
  });
  assert.match(policy.warningMessage ?? "", /examples below/i);
  assert.doesNotMatch(policy.warningMessage ?? "", /highlighted/i);
});
