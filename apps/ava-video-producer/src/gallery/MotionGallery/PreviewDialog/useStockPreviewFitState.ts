import { useMemo } from "react";
import { getFontDependenciesFromStockSource } from "../../../showcase/fontDependencies/hostFontDependencyHelpers";
import { getStockRequestTextFitReport } from "../../../showcase/textFit/getStockRequestTextFitReport";
import { useDocumentFontReadiness } from "../../../textMetrics/loading/useDocumentFontReadiness";
import { VideoThemeSnapshots } from "../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { ThemeDrafts } from "../../../videoThemeEditor/ThemeDrafts/ThemeDrafts";
import { useGalleryVideoTheme } from "../../GalleryVideoTheme/useGalleryVideoTheme";
import type { FilmTextFitReport } from "../../../showcase/textFit/filmTextFit.types";
import type { StockRequest } from "../../../stock/contracts/StockContract.types";
import type { FontReadinessState } from "../../../textMetrics/loading/fontReadiness.types";

/**
 * Current fit report, font readiness, and export identity for a stock modal.
 */
export type StockPreviewFitState = {
  fitReport: FilmTextFitReport;
  fontReadiness: FontReadinessState;
  isReady: boolean;
  themeHash: string;
  filmFontSignature: string;
  requestKey: string;
};

function useStockFitContext(
  options: Readonly<{ presetId: string; request: Readonly<StockRequest> }>,
) {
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
  const dependencies = useMemo(() => {
    const source = VideoThemeSnapshots.toSource({
      snapshot,
      overrideIds: [presetId],
    });
    return getFontDependenciesFromStockSource({ source, request });
  }, [snapshot, presetId, request]);
  return { snapshot, resolved, dependencies, hasIssues };
}

/**
 * Evaluates themed text fit and document font readiness for the active stock
 * motion modal so previews keep stale-labeled last frames and downloads stay
 * disabled until fit and local font loading both succeed.
 */
export function useStockPreviewFitState(
  options: Readonly<{ presetId: string; request: Readonly<StockRequest> }>,
): StockPreviewFitState {
  const { presetId, request } = options;
  const { snapshot, resolved, dependencies, hasIssues } = useStockFitContext({
    presetId,
    request,
  });
  const requestKey = `${presetId}:${resolved.hash}:${dependencies.filmFontSignature}`;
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
    assets: fitReport.ok ? dependencies.assets : [],
    requestKey,
  });
  return {
    fitReport,
    fontReadiness,
    isReady: !hasIssues && fitReport.ok && fontReadiness.status === "ready",
    themeHash: resolved.hash,
    filmFontSignature: dependencies.filmFontSignature,
    requestKey,
  };
}
