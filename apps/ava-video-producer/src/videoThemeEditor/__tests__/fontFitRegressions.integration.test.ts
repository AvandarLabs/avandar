/**
 * Regression tests for monotonic draft revisions (A -> B -> A and nested font
 * signatures), stock stale-frame theme/content isolation, and declared stock
 * fixture expansion in background catalog fit reporting.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { ThemeExportState } from "../../continuity/gallery/CompositionViewer/ThemeExportState/ThemeExportState";
import { advanceStockPreviewFrame } from "../../gallery/MotionGallery/PreviewDialog/advanceStockPreviewFrame";
import { stockContracts } from "../../stock/registry/stockContracts";
import { makeVideoThemeLibraryFromDocuments } from "../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { buildCatalogFitFixturesFromContracts } from "../catalogFitReport/buildCatalogFitFixturesFromContracts";
import { FontFitStatus } from "../FontFitStatus/FontFitStatus";
import { EMPTY_THEME_DRAFT } from "../ThemeDrafts/ThemeDrafts";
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
      condition: label,
    },
  } as StockRequest;
}

test("editing A -> B (overflow) -> A requires a fresh monotonic revision reply", () => {
  const replyA1 = {
    requestKey: REV_A1.requestKey,
    themeHash: "hashA",
    filmFontSignature: "sigA",
    fitOk: true,
    fontsReady: true,
  };
  const afterA1 = FontFitStatus.receiveDraftReply({
    state: FontFitStatus.createDraftPreviewState(REV_A1),
    reply: replyA1,
  });
  const afterB = FontFitStatus.advanceDraftRevision({
    state: afterA1,
    revision: REV_B,
  });
  const backToA = FontFitStatus.advanceDraftRevision({
    state: afterB,
    revision: REV_A2,
  });
  const afterStaleReply = FontFitStatus.receiveDraftReply({
    state: backToA,
    reply: replyA1,
  });
  const status = FontFitStatus.getDraftFitStatus(afterStaleReply);
  assert.equal(status.status, "pending");
  assert.equal(status.canDownload, false);
  assert.equal(status.isPreviewStale, true);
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

test("buildCatalogFitFixturesFromContracts checks both defaultInput and declared contract fixtures", () => {
  const library = makeVideoThemeLibraryFromDocuments([]);
  const fixtures = buildCatalogFitFixturesFromContracts({
    library,
    themeId: "classic",
    draft: EMPTY_THEME_DRAFT,
    revision: "rev-fixtures",
    contracts: { "decision-fork": stockContracts["decision-fork"] },
  });
  const ids = fixtures.map(prop("id"));
  assert.equal(ids.length, 1 + stockContracts["decision-fork"].fixtures.length);
  assert.equal(ids[0], "decision-fork:default");
  stockContracts["decision-fork"].fixtures.forEach((declared) => {
    assert.ok(ids.includes(`decision-fork:${declared.id}`));
  });
  assert.equal(fixtures[0].check(), true);
});
