import { FitDiagnosticAlert } from "../../../../showcase/FitDiagnosticAlert/FitDiagnosticAlert";
import css from "./PreviewMotionCanvas.module.css";
import type { StockPreviewFitState } from "../useStockPreviewFitState";
import type { ReactNode } from "react";

type Props = {
  fitState: StockPreviewFitState;
};

/**
 * Displays stock motion fit diagnostics, font-load errors, or loading status
 * above the preview canvas.
 */
export function StockPreviewStatus({ fitState }: Readonly<Props>): ReactNode {
  if (!fitState.fitReport.ok) {
    return (
      <FitDiagnosticAlert
        item={fitState.fitReport.item}
        issues={fitState.fitReport.issues}
        fallbackMessage="Themed text cannot fit in this motion."
        className={css.previewMotionCanvasFitAlert}
      />
    );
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
