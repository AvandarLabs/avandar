import { useDeferredValue, useMemo, useState } from "react";
import { getStockRequestTextFitReport } from "../../../showcase/textFit/getStockRequestTextFitReport";
import { useDocumentFontReadiness } from "../../../textMetrics/loading/useDocumentFontReadiness";
import { isBuiltInThemeDraft } from "../../../videoThemeEditor/isBuiltInThemeDraft/isBuiltInThemeDraft";
import {
  EMPTY_THEME_DRAFT,
  ThemeDrafts,
  type ThemeDraft,
} from "../../../videoThemeEditor/ThemeDrafts/ThemeDrafts";
import { useGalleryVideoTheme } from "../../GalleryVideoTheme/useGalleryVideoTheme";
import {
  advanceStockPreviewFrame,
  type StockPreviewFrame,
} from "./advanceStockPreviewFrame";
import { buildStockPreviewRequestKey } from "./buildStockPreviewRequestKey";
import { getStockPreviewFitIdentityFromSnapshot } from "./getStockPreviewFitIdentityFromSnapshot";
import type { FilmTextFitReport } from "../../../showcase/textFit/filmTextFit.types";
import type { StockRequest } from "../../../stock/contracts/StockContract.types";
import type { FontReadinessState } from "../../../textMetrics/loading/fontReadiness.types";
import type { FontDependencies } from "../../../videoTheme/typographyDependencies.types";
import type {
  VideoThemeLibrary,
  VideoThemeSource,
} from "../../../videoTheme/videoTheme.types";
import type { VideoThemeSnapshot } from "../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";

/**
 * Current fit report, font readiness, stale-frame state, and export identity
 * for a stock modal.
 */
export type StockPreviewFitState = {
  fitReport: FilmTextFitReport;
  fontReadiness: FontReadinessState;
  isReady: boolean;
  isPreviewStale: boolean;
  renderedFrame: StockPreviewFrame | undefined;
  themeHash: string;
  filmFontSignature: string;
  requestKey: string;
};

type StockFitContext = {
  snapshot: VideoThemeSnapshot;
  outerOverrideIds: string[];
  themeSource: VideoThemeSource;
  themeHash: string;
  dependencies: FontDependencies;
  hasIssues: boolean;
};

/**
 * The inputs a motion's fit check reads from the gallery draft: the library and
 * theme, the draft's theme patch, this motion's own override, and whether the
 * draft is a built-in theme draft.
 */
type FitInputs = Readonly<{
  library: VideoThemeLibrary;
  themeId: string;
  themePatch: ThemeDraft["patch"];
  itemOverride: ThemeDraft["patch"] | undefined;
  hasBuiltInDraft: boolean;
  hasIssues: boolean;
}>;

const EMPTY_FONT_ASSETS: FontDependencies["assets"] = [];
const OTHER_ITEM_OVERRIDES: ThemeDraft["overrides"] = { __other__: {} };
const MAX_CACHED_FIT_REPORTS = 256;
const STOCK_FIT_REPORT_CACHE = new Map<string, FilmTextFitReport>();

function _getCachedStockFitReport(
  options: Readonly<{
    cacheKey: string;
    request: Readonly<StockRequest>;
    snapshot: VideoThemeSnapshot;
    requestKey: string;
    presetId: string;
    outerOverrideIds: string[];
  }>,
): FilmTextFitReport {
  const {
    cacheKey,
    request,
    snapshot,
    requestKey,
    presetId,
    outerOverrideIds,
  } = options;
  const cached = STOCK_FIT_REPORT_CACHE.get(cacheKey);
  if (cached) {
    return cached;
  }
  const report = getStockRequestTextFitReport({
    request,
    theme: snapshot,
    revision: requestKey,
    item: presetId,
    overrideIds: outerOverrideIds,
  });
  if (STOCK_FIT_REPORT_CACHE.size >= MAX_CACHED_FIT_REPORTS) {
    STOCK_FIT_REPORT_CACHE.clear();
  }
  STOCK_FIT_REPORT_CACHE.set(cacheKey, report);
  return report;
}

function _buildScopedDraft(
  options: Readonly<{
    presetId: string;
    themePatch: ThemeDraft["patch"];
    itemOverride: ThemeDraft["patch"] | undefined;
    hasBuiltInDraft: boolean;
  }>,
): ThemeDraft {
  const { presetId, themePatch, itemOverride, hasBuiltInDraft } = options;
  if (itemOverride !== undefined) {
    return { patch: themePatch, overrides: { [presetId]: itemOverride } };
  }
  return {
    patch: themePatch,
    overrides: hasBuiltInDraft
      ? OTHER_ITEM_OVERRIDES
      : EMPTY_THEME_DRAFT.overrides,
  };
}

/**
 * The theme snapshot a motion's fit check runs against: the theme with the
 * draft's patch, plus the motion's own override when it has one.
 */
function useScopedFitSnapshot(
  options: Readonly<{ presetId: string; inputs: FitInputs }>,
): VideoThemeSnapshot {
  const { presetId, inputs } = options;
  return useMemo(() => {
    return ThemeDrafts.toSnapshot({
      library: inputs.library,
      themeId: inputs.themeId,
      draft: _buildScopedDraft({
        presetId,
        themePatch: inputs.themePatch,
        itemOverride: inputs.itemOverride,
        hasBuiltInDraft: inputs.hasBuiltInDraft,
      }),
      itemId: presetId,
    });
  }, [
    inputs.library,
    inputs.themeId,
    inputs.themePatch,
    inputs.itemOverride,
    inputs.hasBuiltInDraft,
    presetId,
  ]);
}

function useStockFitContext(
  options: Readonly<{
    presetId: string;
    request: Readonly<StockRequest>;
    isDeferred?: boolean;
  }>,
): StockFitContext {
  const { presetId, request, isDeferred = false } = options;
  const { library, themeId, validDraft, hasIssues } = useGalleryVideoTheme();
  const themePatch = validDraft.patch;
  const itemOverride = validDraft.overrides[presetId];
  const hasBuiltInDraft = isBuiltInThemeDraft({
    themeId,
    draft: validDraft,
  });
  const themeInputs = useMemo(() => {
    return {
      library,
      themeId,
      themePatch,
      itemOverride,
      hasBuiltInDraft,
      hasIssues,
    };
  }, [library, themeId, themePatch, itemOverride, hasBuiltInDraft, hasIssues]);
  const deferredThemeInputs = useDeferredValue(themeInputs);
  const activeInputs = isDeferred ? deferredThemeInputs : themeInputs;
  const snapshot = useScopedFitSnapshot({ presetId, inputs: activeInputs });
  const identity = useMemo(() => {
    return getStockPreviewFitIdentityFromSnapshot({
      presetId,
      request,
      snapshot,
    });
  }, [presetId, request, snapshot]);
  return {
    snapshot,
    outerOverrideIds: identity.outerOverrideIds,
    themeSource: identity.themeSource,
    themeHash: identity.themeHash,
    dependencies: identity.dependencies,
    hasIssues: activeInputs.hasIssues,
  };
}

function useStockLastValidFrame(
  options: Readonly<{ candidate: StockPreviewFrame; isReady: boolean }>,
): { renderedFrame: StockPreviewFrame | undefined; isPreviewStale: boolean } {
  const [lastValid, setLastValid] = useState<StockPreviewFrame | undefined>();
  const frameState = advanceStockPreviewFrame({
    lastValid,
    candidate: options.candidate,
    isReady: options.isReady,
  });
  if (frameState.nextLastValid !== lastValid) {
    setLastValid(frameState.nextLastValid);
  }
  return {
    renderedFrame: frameState.renderedFrame,
    isPreviewStale: frameState.isPreviewStale,
  };
}

/**
 * The fit report for one motion's request under its scoped snapshot. Reports
 * are cached by request and overrides, so an unchanged check is not repeated.
 */
function useStockFitReport(
  options: Readonly<{
    presetId: string;
    request: Readonly<StockRequest>;
    context: StockFitContext;
    requestKey: string;
  }>,
): FilmTextFitReport {
  const { presetId, request, context, requestKey } = options;
  return useMemo(() => {
    const cacheKey = `${requestKey}|${context.outerOverrideIds.join(",")}`;
    return _getCachedStockFitReport({
      cacheKey,
      request,
      snapshot: context.snapshot,
      requestKey,
      presetId,
      outerOverrideIds: context.outerOverrideIds,
    });
  }, [
    request,
    context.snapshot,
    requestKey,
    presetId,
    context.outerOverrideIds,
  ]);
}

/**
 * Evaluates themed text fit and document font readiness for the active stock
 * motion modal under the exact `stock-<presetId>` export outer scope so
 * previews keep stale-labeled last frames and export identities match delivery.
 */
export function useStockPreviewFitState(
  options: Readonly<{
    presetId: string;
    request: Readonly<StockRequest>;
    isDeferred?: boolean;
  }>,
): StockPreviewFitState {
  const { presetId, request, isDeferred = false } = options;
  const context = useStockFitContext({ presetId, request, isDeferred });
  const requestKey = useMemo(() => {
    return buildStockPreviewRequestKey({
      presetId,
      themeHash: context.themeHash,
      snapshot: context.snapshot,
      request,
    });
  }, [presetId, context.themeHash, context.snapshot, request]);
  const fitReport = useStockFitReport({
    presetId,
    request,
    context,
    requestKey,
  });
  const fontReadiness = useDocumentFontReadiness({
    assets: fitReport.ok ? context.dependencies.assets : EMPTY_FONT_ASSETS,
    requestKey,
  });
  const isReady =
    !context.hasIssues && fitReport.ok && fontReadiness.status === "ready";
  const frameState = useStockLastValidFrame({
    candidate: { key: requestKey, request, themeSource: context.themeSource },
    isReady,
  });
  return {
    fitReport,
    fontReadiness,
    isReady,
    isPreviewStale: frameState.isPreviewStale,
    renderedFrame: frameState.renderedFrame,
    themeHash: context.themeHash,
    filmFontSignature: context.dependencies.filmFontSignature,
    requestKey,
  };
}
