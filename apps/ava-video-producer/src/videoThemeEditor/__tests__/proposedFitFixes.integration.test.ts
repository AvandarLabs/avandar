import assert from "node:assert/strict";
import test from "node:test";
import { getStockRequestTextFitReport } from "../../showcase/textFit/getStockRequestTextFitReport";
import { stockContracts } from "../../stock/registry/stockContracts";
import { makeVideoThemeLibraryFromDocuments } from "../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import {
  buildIncrementalCatalogSnapshot,
  getChangedOverrideItemIds,
} from "../catalogFitReport/catalogIncrementalHelpers";
import { DraftThemeResolution } from "../DraftThemeResolution/DraftThemeResolution";
import {
  createProposedCapabilityFixesFromIssues,
  findLinkedCapabilityIssueForRow,
  formatCapabilityDiagnostic,
} from "../FontFitStatus/capabilityIssues/capabilityIssueGuidance";
import { createProposedFitFixesFromIssues } from "../FontFitStatus/proposedFitFixes/createProposedFitFixesFromIssues";
import {
  EMPTY_THEME_DRAFT,
  ThemeDrafts,
  type ThemeDraft,
} from "../ThemeDrafts/ThemeDrafts";
import { TokenRows } from "../TokenRows/TokenRows";
import type { FilmTextFitIssue } from "../../showcase/textFit/filmTextFit.types";
import type {
  StockPresetId,
  StockRequest,
} from "../../stock/contracts/StockContract.types";

function _makeStockEvaluator(
  options: Readonly<{
    library: ReturnType<typeof makeVideoThemeLibraryFromDocuments>;
    themeId: string;
    presetId: StockPresetId;
  }>,
) {
  const { library, themeId, presetId } = options;
  const contract = stockContracts[presetId];
  return (candidateDraft: ThemeDraft) => {
    const snapshot = ThemeDrafts.toSnapshot({
      library,
      themeId,
      draft: candidateDraft,
      itemId: presetId,
    });
    const report = getStockRequestTextFitReport({
      request: {
        preset: presetId,
        schemaVersion: 1,
        input: contract.defaultInput,
      } as StockRequest,
      theme: snapshot,
      revision: "verify-fix",
      item: presetId,
      overrideIds: [presetId],
    });
    return { ok: report.ok, issueCount: report.issues.length };
  };
}

test("line-overlap on JetBrains Mono proposes verified line-spacing and compact-font fixes", () => {
  const library = makeVideoThemeLibraryFromDocuments([]);
  const draft = ThemeDrafts.setTokenInDraft({
    draft: EMPTY_THEME_DRAFT,
    scope: { kind: "theme" },
    tokenPath: "atomic.fontFamily.primary",
    value: "jetbrainsMono",
  });
  const evaluateDraft = _makeStockEvaluator({
    library,
    themeId: "figtree-studio",
    presetId: "network-graph",
  });
  const initialReport = getStockRequestTextFitReport({
    request: {
      preset: "network-graph",
      schemaVersion: 1,
      input: stockContracts["network-graph"].defaultInput,
    } as StockRequest,
    theme: ThemeDrafts.toSnapshot({
      library,
      themeId: "figtree-studio",
      draft,
      itemId: "network-graph",
    }),
    revision: "initial",
    item: "network-graph",
    overrideIds: ["network-graph"],
  });
  assert.equal(initialReport.ok, false);

  const fixes = createProposedFitFixesFromIssues({
    library,
    themeId: "figtree-studio",
    draft,
    scope: { kind: "theme" },
    issues: initialReport.issues,
    evaluateDraft,
  });

  const catalogFixes = createProposedFitFixesFromIssues({
    library,
    themeId: "figtree-studio",
    draft,
    scope: { kind: "theme" },
    issues: initialReport.issues,
    evaluationExampleCount: 1,
    evaluateDraft: (candidateDraft) => {
      const result = evaluateDraft(candidateDraft);
      return { ok: result.ok, issueCount: result.ok ? 0 : 1 };
    },
  });
  assert.equal(catalogFixes[0].isVerifiedFix, true);
  assert.match(catalogFixes[0].description, /Fixes all 1 failing example\./);
  assert.equal(evaluateDraft(catalogFixes[0].draft).ok, true);

  assert.ok(fixes.length >= 2 && fixes.length <= 3);
  assert.match(fixes[0].title, /line spacing|line height/i);
  assert.equal(fixes[0].isVerifiedFix, true);
  assert.ok(
    fixes.some((fix) => {
      return /Figtree Studio/i.test(fix.title);
    }),
  );
  fixes.forEach((fix) => {
    const resolved = DraftThemeResolution.makeDraftThemeResultFromDraft({
      library,
      themeId: "figtree-studio",
      draft: fix.draft,
      scope: { kind: "theme" },
    });
    assert.equal(resolved.ok, true, fix.title);
    assert.equal(evaluateDraft(fix.draft).ok, true, fix.title);
  });
});

test("overflow errors propose 2 to 3 smaller font sizes that preserve sibling type fields and resolve fit", () => {
  const library = makeVideoThemeLibraryFromDocuments([]);
  const oversizedChoiceDraft = ThemeDrafts.setTokenInDraft({
    draft: EMPTY_THEME_DRAFT,
    scope: { kind: "theme" },
    tokenPath: "text.graphic.choice",
    value: {
      family: "$atomic.fontFamily.primary",
      size: "$fontSizes.28",
      weight: "$atomic.fontWeight.regular",
      color: "$color.text",
    },
  });
  const evaluateDraft = _makeStockEvaluator({
    library,
    themeId: "figtree-studio",
    presetId: "decision-fork",
  });
  const initialReport = getStockRequestTextFitReport({
    request: {
      preset: "decision-fork",
      schemaVersion: 1,
      input: stockContracts["decision-fork"].defaultInput,
    } as StockRequest,
    theme: ThemeDrafts.toSnapshot({
      library,
      themeId: "figtree-studio",
      draft: oversizedChoiceDraft,
      itemId: "decision-fork",
    }),
    revision: "initial",
    item: "decision-fork",
    overrideIds: ["decision-fork"],
  });
  assert.equal(initialReport.ok, false);

  const fixes = createProposedFitFixesFromIssues({
    library,
    themeId: "figtree-studio",
    draft: oversizedChoiceDraft,
    scope: { kind: "theme" },
    issues: initialReport.issues,
    evaluateDraft,
  });

  assert.ok(fixes.length >= 2 && fixes.length <= 3);
  const sizeFixes = fixes.filter((fix) => {
    return /\b\d+\s*px\b/i.test(fix.title);
  });
  assert.ok(
    sizeFixes.length >= 2,
    JSON.stringify(
      fixes.map((fix) => {
        return fix.title;
      }),
    ),
  );
  const applied = DraftThemeResolution.makeDraftThemeResultFromDraft({
    library,
    themeId: "figtree-studio",
    draft: sizeFixes[0].draft,
    scope: { kind: "theme" },
  });
  assert.equal(applied.ok, true);
  assert.equal(
    applied.theme.semantic.text.graphic.choice.fontId,
    "figtreeStudio",
  );
  assert.ok(applied.theme.semantic.text.graphic.choice.fontSize < 28);
  assert.equal(evaluateDraft(sizeFixes[0].draft).ok, true);
});

test("caption-fit and item-scope fixes write cleanly to the active scope without mutating theme patch", () => {
  const library = makeVideoThemeLibraryFromDocuments([]);
  const captionIssue: FilmTextFitIssue = {
    item: "shared-object-handoff",
    scopePath: "composition:shared-object-handoff",
    slotId: "caption.0",
    field: "captions.0.text",
    fieldPath: ["captions", 0, "text"],
    tokenPath: "text.stage.caption",
    fontId: "figtreeStudio",
    instanceId: "500",
    reason: "caption-fit",
    message: "caption-fit (figtreeStudio/500)",
    required: 120,
    available: 90,
  };
  const fixes = createProposedFitFixesFromIssues({
    library,
    themeId: "figtree-studio",
    draft: EMPTY_THEME_DRAFT,
    scope: { kind: "item", itemId: "shared-object-handoff" },
    issues: [captionIssue],
  });
  assert.ok(fixes.length >= 2 && fixes.length <= 3);
  assert.ok(
    fixes.some((fix) => {
      return /\b\d+\s*px\b/i.test(fix.title);
    }),
  );
  fixes.forEach((fix) => {
    assert.deepEqual(fix.draft.patch, {});
    assert.ok(fix.draft.overrides["shared-object-handoff"]);
    const resolved = DraftThemeResolution.makeDraftThemeResultFromDraft({
      library,
      themeId: "figtree-studio",
      draft: fix.draft,
      scope: { kind: "item", itemId: "shared-object-handoff" },
    });
    assert.equal(resolved.ok, true, fix.title);
  });
});

test("missing-glyph skips ineffective fixes when live evaluation shows no improvement", () => {
  const library = makeVideoThemeLibraryFromDocuments([]);
  const missingGlyphIssue: FilmTextFitIssue = {
    item: "decision-fork",
    scopePath: "stock:decision-fork",
    slotId: "prompt",
    field: "input.prompt",
    fieldPath: ["input", "prompt"],
    tokenPath: "text.graphic.question",
    fontId: "figtreeStudio",
    instanceId: "400",
    reason: "missing-glyph",
    message: "missing-glyph (figtreeStudio/400)",
    codePoint: 0x754c,
  };
  const unfixable = createProposedFitFixesFromIssues({
    library,
    themeId: "figtree-studio",
    draft: EMPTY_THEME_DRAFT,
    scope: { kind: "theme" },
    issues: [missingGlyphIssue],
    evaluateDraft: () => {
      return { ok: false, issueCount: 1 };
    },
  });
  assert.deepEqual(unfixable, []);

  const fixable = createProposedFitFixesFromIssues({
    library,
    themeId: "figtree-studio",
    draft: EMPTY_THEME_DRAFT,
    scope: { kind: "theme" },
    issues: [missingGlyphIssue],
  });
  assert.ok(fixable.length >= 1);
  assert.ok(
    fixable.every((fix) => {
      return !/Figtree Studio/i.test(fix.title);
    }),
  );
});

test("stage-only font capability errors format plainly, highlight the linked font row, and offer verified Apply fix options", () => {
  const library = makeVideoThemeLibraryFromDocuments([]);
  const brokenDraft = ThemeDrafts.setTokenInDraft({
    draft: EMPTY_THEME_DRAFT,
    scope: { kind: "theme" },
    tokenPath: "atomic.fontFamily.arial",
    value: "figtree",
  });
  const resolved = DraftThemeResolution.makeDraftThemeResultFromDraft({
    library,
    themeId: "avandar",
    draft: brokenDraft,
    scope: { kind: "theme" },
  });
  assert.equal(resolved.ok, false);
  if (resolved.ok) {
    return;
  }
  const formatted = formatCapabilityDiagnostic(resolved.issues[0]);
  assert.match(formatted.headline, /cannot be used for motion graphics/i);
  assert.match(formatted.howToFix, /measured font|Figtree Studio|Inter|Arial/i);

  const baseResult = DraftThemeResolution.makeDraftThemeResultFromDraft({
    library,
    themeId: "avandar",
    draft: EMPTY_THEME_DRAFT,
    scope: { kind: "theme" },
  });
  assert.equal(baseResult.ok, true);
  if (!baseResult.ok) {
    return;
  }
  const rows = TokenRows.listTokenRows({
    library,
    themeId: "avandar",
    draft: brokenDraft,
    scope: { kind: "theme" },
    merged: resolved.merged,
    theme: baseResult.theme,
  });
  const arialRow = rows.find((row) => {
    return row.path === "atomic.fontFamily.arial";
  });
  assert.ok(arialRow);
  const linkedIssue = findLinkedCapabilityIssueForRow({
    row: arialRow,
    rows,
    issues: resolved.issues,
  });
  assert.ok(linkedIssue);

  const fixes = createProposedCapabilityFixesFromIssues({
    library,
    themeId: "avandar",
    draft: brokenDraft,
    scope: { kind: "theme" },
    issues: resolved.issues,
  });
  assert.ok(fixes.length >= 2 && fixes.length <= 3);
  fixes.forEach((fix) => {
    const check = DraftThemeResolution.makeDraftThemeResultFromDraft({
      library,
      themeId: "avandar",
      draft: fix.draft,
      scope: { kind: "theme" },
    });
    assert.equal(check.ok, true, fix.title);
  });
});

test("getChangedOverrideItemIds detects only items whose override changed", () => {
  const prev = {
    "network-graph": {
      other: { video: { semantic: { color: { accent: "#111111" } } } },
    },
    "decision-fork": {
      other: { video: { semantic: { color: { accent: "#222222" } } } },
    },
  };
  const next = {
    "network-graph": {
      other: { video: { semantic: { color: { accent: "#333333" } } } },
    },
    "decision-fork": {
      other: { video: { semantic: { color: { accent: "#222222" } } } },
    },
  };
  assert.deepEqual(
    getChangedOverrideItemIds({ previousOverrides: prev, nextOverrides: next }),
    ["network-graph"],
  );
  const merged = buildIncrementalCatalogSnapshot({
    previousSnapshot: {
      revision: "rev-1",
      total: 869,
      checked: 869,
      pending: 0,
      failed: 2,
      failedIds: ["network-graph:default", "decision-fork:dense"],
      failedExamples: [
        {
          id: "network-graph:default",
          presetId: "network-graph",
          fixtureId: "default",
          label: "Network Graph (default)",
          issues: [],
        },
        {
          id: "decision-fork:dense",
          presetId: "decision-fork",
          fixtureId: "dense",
          label: "Decision Fork (dense)",
          issues: [],
        },
      ],
      isComplete: true,
    },
    updatedPresetIds: ["network-graph"],
    updatedFailures: [],
    revision: "rev-2",
  });
  assert.equal(merged.revision, "rev-2");
  assert.equal(merged.failed, 1);
  assert.deepEqual(merged.failedIds, ["decision-fork:dense"]);
  assert.equal(merged.checked, 869);
  assert.equal(merged.pending, 0);
});
