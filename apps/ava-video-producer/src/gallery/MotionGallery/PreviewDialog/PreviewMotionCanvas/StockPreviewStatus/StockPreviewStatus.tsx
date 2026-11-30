import { FitDiagnosticAlert } from "../../../../../showcase/FitDiagnosticAlert";
import { ProposedFitFixesList } from "../../../../../videoThemeEditor/FitReportPanel/ProposedFitFixesList/ProposedFitFixesList";
import css from "./StockPreviewStatus.module.css";
import type { ProposedFitFix } from "../../../../../videoThemeEditor/FontFitStatus/proposedFitFixes/proposedFitFixes.types";
import type { StockPreviewFitState } from "../../useStockPreviewFitState";
import type { ReactNode } from "react";

const EMPTY_PROPOSED_FIXES: readonly ProposedFitFix[] = [];

type Props = {
  fitState: StockPreviewFitState;
  proposedFixes?: readonly ProposedFitFix[];
  onApplyFix?: (fix: ProposedFitFix) => void;
};

/**
 * Displays stock motion fit diagnostics, font-load errors, or loading status
 * above the preview canvas.
 */
export function StockPreviewStatus({
  fitState,
  proposedFixes = EMPTY_PROPOSED_FIXES,
  onApplyFix,
}: Readonly<Props>): ReactNode {
  if (!fitState.fitReport.ok) {
    return (
      <FitDiagnosticAlert
        item={fitState.fitReport.item}
        issues={fitState.fitReport.issues}
        fallbackMessage="Themed text cannot fit in this motion."
        className={css.stockPreviewStatusFitAlert}
        actions={
          onApplyFix && proposedFixes.length > 0 ? (
            <ProposedFitFixesList
              fixes={proposedFixes}
              onApplyFix={onApplyFix}
            />
          ) : null
        }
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
