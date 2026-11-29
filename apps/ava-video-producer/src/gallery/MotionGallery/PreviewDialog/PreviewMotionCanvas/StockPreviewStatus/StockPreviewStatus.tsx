import { FitDiagnosticAlert } from "../../../../../showcase/FitDiagnosticAlert";
import css from "./StockPreviewStatus.module.css";
import type { StockPreviewFitState } from "../../useStockPreviewFitState";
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
        className={css.stockPreviewStatusFitAlert}
      />
    );
  }
  if (fitState.fontReadiness.status === "error") {
    return (
      <p className={css.stockPreviewStatusFitAlert} role="alert">
        {fitState.fontReadiness.message}
      </p>
    );
  }
  if (fitState.fontReadiness.status === "loading") {
    return (
      <p
        className={css.stockPreviewStatusLoading}
        role="status"
        aria-busy="true"
      >
        Loading local fonts...
      </p>
    );
  }
  return null;
}
