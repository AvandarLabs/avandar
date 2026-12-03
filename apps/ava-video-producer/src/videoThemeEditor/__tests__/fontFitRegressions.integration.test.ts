/**
 * Regression tests for monotonic draft revisions (A -> B -> A and nested font
 * signatures), stock stale-frame theme/content isolation, and declared stock
 * fixture expansion in background catalog fit reporting.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { noop, prop } from "@avandar/utils";
import { ThemeExportState } from "../../continuity/gallery/CompositionViewer/ThemeExportState/ThemeExportState";
import { makeCompositionThemeStateFromReplies } from "../../continuity/gallery/CompositionViewer/useCompositionTheme/makeCompositionThemeStateFromReplies";
import { mergeCompositionAcknowledgement } from "../../continuity/gallery/CompositionViewer/useCompositionTheme/receiveCompositionPlayerReply";
import { advanceStockPreviewFrame } from "../../gallery/MotionGallery/PreviewDialog/advanceStockPreviewFrame";
import { stockContracts } from "../../stock/registry/stockContracts";
import { makeVideoThemeLibraryFromDocuments } from "../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { makeCatalogFitFixturesFromContracts } from "../catalogFitReport/makeCatalogFitFixturesFromContracts";
import { EMPTY_THEME_DRAFT } from "../ThemeDrafts/ThemeDrafts";
import type { PlayerReplies } from "../../continuity/gallery/CompositionViewer/useCompositionTheme/useCompositionTheme.types";
import type { StockRequest } from "../../stock/contracts/StockContract.types";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";

const BASE_EXPORT_INPUT = {
  isScene: false,
  hasDraftIssues: false,
  expectedHash: "hashA",
  expectedRequestKey: "film:r3:hashA:0",
  expectedFilmFontSignature: "sigA",
  requireStrictReadiness: true,
  isTimedOut: false,
};

const SAMPLE_LIBRARY = makeVideoThemeLibraryFromDocuments([]);
const VALID_SOURCE_A: VideoThemeSource = {
  library: SAMPLE_LIBRARY,
  themeId: "classic",
};
const OVERFLOW_SOURCE_B: VideoThemeSource = {
  library: SAMPLE_LIBRARY,
  themeId: "avandar",
};

const REV_A1 = {
  requestKey: "film:r1:hashA:0",
  themeHash: "hashA",
  filmFontSignature: "sigA",
};
const REV_B = {
  requestKey: "film:r2:hashB:0",
  themeHash: "hashB",
  filmFontSignature: "sigB",
};
const REV_A2 = {
  requestKey: "film:r3:hashA:0",
  themeHash: "hashA",
  filmFontSignature: "sigA",
};

function _makeSampleRequest(label: string): StockRequest {
  return {
    preset: "decision-fork",
    schemaVersion: 1,
    input: {
      ...stockContracts["decision-fork"].defaultInput,
      prompt: label,
    },
  };
}

test("editing A -> B (overflow) -> A requires a fresh monotonic revision reply", () => {
  const replyA1 = {
    requestKey: REV_A1.requestKey,
    hash: "hashA",
    issues: [],
    filmFontSignature: "sigA",
    fitOk: true,
    fontsReady: true,
  };
  const initial: PlayerReplies = {
    id: "film",
    currentRevision: REV_A1,
    paths: [],
  };
  const afterA1 = mergeCompositionAcknowledgement({
    current: initial,
    acknowledgement: replyA1,
  });
  const afterB: PlayerReplies = {
    ...afterA1,
    currentRevision: REV_B,
    currentAcknowledgement: undefined,
  };
  const backToA: PlayerReplies = {
    ...afterB,
    currentRevision: REV_A2,
    currentAcknowledgement: undefined,
  };
  const afterStaleReply = mergeCompositionAcknowledgement({
    current: backToA,
    acknowledgement: replyA1,
  });
  const state = makeCompositionThemeStateFromReplies({
    isScene: false,
    hasDraftIssues: false,
    expectedHash: REV_A2.themeHash,
    expectedFilmFontSignature: REV_A2.filmFontSignature,
    requestKey: REV_A2.requestKey,
    isTimedOut: false,
    replies: afterStaleReply,
    retry: noop,
  });
  assert.deepEqual(state.exportState, { kind: "pending" });
  assert.equal(state.isPreviewStale, true);
  assert.equal(state.acknowledgedIdentity, undefined);
});

test("ThemeExportState ignores stale fitOk=false replies for superseded requests", () => {
  const result = ThemeExportState.getThemeExportState({
    ...BASE_EXPORT_INPUT,
    acknowledgement: {
      hash: "hashA",
      issues: [],
      requestKey: "film:r2:hashB:0",
      filmFontSignature: "sigB",
      fitOk: false,
      fontsReady: true,
    },
  });
  assert.deepEqual(result, { kind: "pending" });
});

test("ThemeExportState keeps download pending when nested font signature differs", () => {
  const result = ThemeExportState.getThemeExportState({
    ...BASE_EXPORT_INPUT,
    expectedFilmFontSignature: "sig-nested-2",
    acknowledgement: {
      hash: "hashA",
      issues: [],
      requestKey: "film:r3:hashA:0",
      filmFontSignature: "sig-nested-1",
      fitOk: true,
      fontsReady: true,
    },
  });
  assert.deepEqual(result, { kind: "pending" });
});

test("advanceStockPreviewFrame updates lastValid on valid content edits before a later freeze", () => {
  const frameAlpha = {
    key: "decision-fork:h1:s1:Alpha",
    request: _makeSampleRequest("Alpha"),
    themeSource: VALID_SOURCE_A,
  };
  const frameBeta = {
    key: "decision-fork:h1:s1:Beta",
    request: _makeSampleRequest("Beta"),
    themeSource: VALID_SOURCE_A,
  };
  const afterAlpha = advanceStockPreviewFrame({
    lastValid: undefined,
    candidate: frameAlpha,
    isReady: true,
  });
  const afterBeta = advanceStockPreviewFrame({
    lastValid: afterAlpha.nextLastValid,
    candidate: frameBeta,
    isReady: true,
  });
  assert.equal(afterBeta.nextLastValid?.key, frameBeta.key);
  assert.equal(afterBeta.isPreviewStale, false);
});

test("advanceStockPreviewFrame keeps prior valid themeSource when a newer theme overflows", () => {
  const validFrame = {
    key: "decision-fork:h1:s1:Beta",
    request: _makeSampleRequest("Beta"),
    themeSource: VALID_SOURCE_A,
  };
  const failingFrame = {
    key: "decision-fork:h2:s2:Beta",
    request: _makeSampleRequest("Beta"),
    themeSource: OVERFLOW_SOURCE_B,
  };
  const initialPending = advanceStockPreviewFrame({
    lastValid: undefined,
    candidate: failingFrame,
    isReady: false,
  });
  assert.equal(initialPending.isPreviewStale, false);
  const staleAfterValid = advanceStockPreviewFrame({
    lastValid: validFrame,
    candidate: failingFrame,
    isReady: false,
  });
  assert.equal(staleAfterValid.isPreviewStale, true);
  assert.equal(staleAfterValid.renderedFrame?.themeSource, VALID_SOURCE_A);
});

test("makeCatalogFitFixturesFromContracts emits defaultInput plus every declared contract fixture id and passes the default check", () => {
  const library = makeVideoThemeLibraryFromDocuments([]);
  const fixtures = makeCatalogFitFixturesFromContracts({
    library,
    themeId: "classic",
    draft: EMPTY_THEME_DRAFT,
    revision: "rev-fixtures",
    contracts: { "decision-fork": stockContracts["decision-fork"] },
  });
  const ids = fixtures.map(prop("id"));
  assert.equal(ids.length, 1 + stockContracts["decision-fork"].fixtures.length);
  assert.equal(ids[0], "decision-fork:default");
  assert.equal(fixtures[0].label.includes("(default)"), false);
  stockContracts["decision-fork"].fixtures.forEach((declared) => {
    assert.ok(ids.includes(`decision-fork:${declared.id}`));
  });
  assert.deepEqual(fixtures[0].check(), []);
});

test("makeCatalogFitFixturesFromContracts excludes legacy CJK, emoji, and Greek stress fixtures when requested", () => {
  const library = makeVideoThemeLibraryFromDocuments([]);
  const allFixtures = makeCatalogFitFixturesFromContracts({
    library,
    themeId: "figtree-studio",
    draft: EMPTY_THEME_DRAFT,
    revision: "rev-all",
    contracts: {
      "paired-contrast": stockContracts["paired-contrast"],
      "journal-receipts": stockContracts["journal-receipts"],
    },
  });
  const supportedOnly = makeCatalogFitFixturesFromContracts({
    library,
    themeId: "figtree-studio",
    draft: EMPTY_THEME_DRAFT,
    revision: "rev-supported",
    excludeLegacyScriptStressFixtures: true,
    contracts: {
      "paired-contrast": stockContracts["paired-contrast"],
      "journal-receipts": stockContracts["journal-receipts"],
    },
  });
  const allIds = allFixtures.map(prop("id"));
  const supportedIds = supportedOnly.map(prop("id"));
  assert.ok(allIds.includes("paired-contrast:dense"));
  assert.ok(allIds.includes("journal-receipts:changed"));
  assert.ok(!supportedIds.includes("paired-contrast:dense"));
  assert.ok(!supportedIds.includes("journal-receipts:changed"));
  assert.ok(supportedIds.includes("paired-contrast:default"));
  assert.ok(supportedIds.includes("paired-contrast:minimum"));
  assert.ok(supportedIds.includes("journal-receipts:default"));
});
