import { useMemo, useState } from "react";
import { getFontDependenciesFromStockSource } from "../../../showcase/fontDependencies/hostFontDependencyHelpers";
import { getStockRequestTextFitReport } from "../../../showcase/textFit/getStockRequestTextFitReport";
import { useDocumentFontReadiness } from "../../../textMetrics/loading/useDocumentFontReadiness";
import {
  type VideoThemeSnapshot,
  VideoThemeSnapshots,
} from "../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { ThemeDrafts } from "../../../videoThemeEditor/ThemeDrafts/ThemeDrafts";
import { useGalleryVideoTheme } from "../../GalleryVideoTheme/useGalleryVideoTheme";
import {
  advanceStockPreviewFrame,
  type StockPreviewFrame,
} from "./advanceStockPreviewFrame";
import type { FilmTextFitReport } from "../../../showcase/textFit/filmTextFit.types";
import type { StockRequest } from "../../../stock/contracts/StockContract.types";
import type { FontReadinessState } from "../../../textMetrics/loading/fontReadiness.types";
import type { FontDependencies } from "../../../videoTheme/typographyDependencies.types";
import type { VideoThemeSource } from "../../../videoTheme/videoTheme.types";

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
  themeSource: VideoThemeSource;
  themeHash: string;
  dependencies: FontDependencies;
  hasIssues: boolean;
};

const EMPTY_FONT_ASSETS: FontDependencies["assets"] = [];

function useStockFitContext(
  options: Readonly<{ presetId: string; request: Readonly<StockRequest> }>,
): StockFitContext {
  const { presetId, request } = options;
  const { library, themeId, validDraft, hasIssues } = useGalleryVideoTheme();
  const snapshot = useMemo(() => {
    return ThemeDrafts.toSnapshot({
      library,
      themeId,
      draft: validDraft,
      itemId: presetId,
    });
  }, [library, themeId, validDraft, presetId]);
  const resolved = useMemo(() => {
    return VideoThemeSnapshots.toResolvedTheme({
      snapshot,
      overrideIds: [presetId],
    });
  }, [snapshot, presetId]);
  const themeSource = useMemo(() => {
    return VideoThemeSnapshots.toSource({ snapshot, overrideIds: [presetId] });
  }, [snapshot, presetId]);
  const dependencies = useMemo(() => {
    return getFontDependenciesFromStockSource({ source: themeSource, request });
  }, [themeSource, request]);
  return {
    snapshot,
    themeSource,
    themeHash: resolved.hash,
    dependencies,
    hasIssues,
  };
}

/**
 * Evaluates themed text fit and document font readiness for the active stock
 * motion modal so previews keep stale-labeled last frames with their prior
 * valid theme and content until fit and local font loading both succeed.
 */
export function useStockPreviewFitState(
  options: Readonly<{ presetId: string; request: Readonly<StockRequest> }>,
): StockPreviewFitState {
  const { presetId, request } = options;
  const { snapshot, themeSource, themeHash, dependencies, hasIssues } =
    useStockFitContext({ presetId, request });
  const contentKey = useMemo(() => {
    return JSON.stringify(request);
  }, [request]);
  const requestKey = `${presetId}:${themeHash}:${dependencies.filmFontSignature}:${contentKey}`;
  const fitReport = useMemo(() => {
    return getStockRequestTextFitReport({
      request,
      theme: snapshot,
      revision: requestKey,
      item: presetId,
      overrideIds: [presetId],
    });
  }, [request, snapshot, requestKey, presetId]);
  const fontReadiness = useDocumentFontReadiness({
    assets: fitReport.ok ? dependencies.assets : EMPTY_FONT_ASSETS,
    requestKey,
  });
  const isReady =
    !hasIssues && fitReport.ok && fontReadiness.status === "ready";
  const [lastValid, setLastValid] = useState<StockPreviewFrame | undefined>();
  const frameState = advanceStockPreviewFrame({
    lastValid,
    candidate: { key: requestKey, request, themeSource },
    isReady,
  });
  if (frameState.nextLastValid !== lastValid) {
    setLastValid(frameState.nextLastValid);
  }
  return {
    fitReport,
    fontReadiness,
    isReady,
    isPreviewStale: frameState.isPreviewStale,
    renderedFrame: frameState.renderedFrame,
    themeHash,
    filmFontSignature: dependencies.filmFontSignature,
    requestKey,
  };
}
