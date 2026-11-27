import { useState, type ReactNode } from "react";
import { StockGraphic } from "../../../../stock/StockGraphic/StockGraphic";
import { VideoTokenUsageContext } from "../../../../videoTheme/TokenUsage/TokenUsage";
import { useObservedTokenUsage } from "../../../../videoThemeEditor/createObservedTokenUsage/useObservedTokenUsage";
import { FontFitStatus } from "../../../../videoThemeEditor/fontFitStatus";
import { GalleryItemTheme } from "../../../GalleryVideoTheme/GalleryItemTheme";
import css from "./PreviewMotionCanvas.module.css";
import type { StockRequest } from "../../../../stock/contracts/StockContract.types";
import type { Preset } from "../../Preset.types";
import type { StockPreviewFitState } from "../useStockPreviewFitState";

type Props = {
  preset: Preset;
  request: Readonly<StockRequest>;
  fitState: Readonly<StockPreviewFitState>;
  frame: number;
  usage: ReturnType<typeof useObservedTokenUsage>;
};

function _renderStockFitAlert(
  fitState: Readonly<StockPreviewFitState>,
): ReactNode {
  const primary = fitState.fitReport.issues[0];
  const formatted = primary
    ? FontFitStatus.formatFitDiagnostic(primary)
    : undefined;
  return (
    <div
      className={css.previewMotionCanvasFitAlert}
      role="alert"
      data-text-fit-error="true"
      data-text-fit-item={primary?.item ?? fitState.fitReport.item}
      data-text-fit-field={primary?.field ?? ""}
      data-text-fit-slot={primary?.slotId ?? ""}
      data-text-fit-token={primary?.tokenPath ?? ""}
    >
      <strong>
        {formatted
          ? `Text fit error in ${formatted.item} (${formatted.field} · ${formatted.slotId})`
          : "Themed text cannot fit in this motion."}
      </strong>
      {formatted ? (
        <span>{`Face: ${formatted.face}. ${formatted.detail}. ${formatted.message}`}</span>
      ) : null}
    </div>
  );
}

function _renderStockStatus(
  fitState: Readonly<StockPreviewFitState>,
): ReactNode {
  if (!fitState.fitReport.ok) {
    return _renderStockFitAlert(fitState);
  }
  if (fitState.fontReadiness.status === "error") {
    return (
      <p className={css.previewMotionCanvasFitAlert} role="alert">
        {fitState.fontReadiness.message}
      </p>
    );
  }
  if (fitState.fontReadiness.status === "loading") {
    return (
      <p
        className={css.previewMotionCanvasStale}
        role="status"
        aria-busy="true"
      >
        Loading local fonts...
      </p>
    );
  }
  return null;
}

/**
 * Draws the selected motion, surfaces current-item fit diagnostics first, and
 * keeps the last valid frame labeled stale while a newer draft fails or loads.
 */
export function PreviewMotionCanvas({
  preset,
  request,
  fitState,
  frame,
  usage,
}: Readonly<Props>): ReactNode {
  const [lastValid, setLastValid] = useState<
    Readonly<{ key: string; request: Readonly<StockRequest> }> | undefined
  >();
  if (fitState.isReady && lastValid?.key !== fitState.requestKey) {
    setLastValid({ key: fitState.requestKey, request });
  }
  const renderedRequest = fitState.isReady ? request : lastValid?.request;
  return (
    <div className={css.previewMotionCanvasDialogStage}>
      <div className={css.previewMotionCanvasDialogCanvas}>
        {_renderStockStatus(fitState)}
        {!fitState.isReady && renderedRequest ? (
          <p
            className={css.previewMotionCanvasStale}
            role="status"
            data-stale-preview="true"
          >
            Stale preview: showing the last valid frame until the current draft
            fits and its fonts finish loading.
          </p>
        ) : null}
        {renderedRequest ? (
          <GalleryItemTheme itemId={preset.id}>
            <VideoTokenUsageContext.Provider value={usage.report}>
              <StockGraphic {...renderedRequest} frame={frame} />
            </VideoTokenUsageContext.Provider>
          </GalleryItemTheme>
        ) : null}
      </div>
    </div>
  );
}
