import { FitDiagnosticAlert } from "../../../../../showcase/FitDiagnosticAlert";
import { ProposedFitFixesList } from "../../../../../videoThemeEditor/FitReportPanel/ProposedFitFixesList/ProposedFitFixesList";
import css from "./StockPreviewStatus.module.css";
import type { ProposedFitFix } from "../../../../../videoThemeEditor/FontFitStatus/proposedFitFixes/proposedFitFixes.types";
import type { StockPreviewFitState } from "../../useStockPreviewFitState";
import type { ReactNode } from "react";

type Props = {
  fitReport: StockPreviewFitState["fitReport"];
  proposedFixes: readonly ProposedFitFix[];
  onApplyFix?: (fix: ProposedFitFix) => void;
};

/**
 * The alert for a motion whose themed text does not fit, with the proposed
 * fixes when the caller can apply them.
 */
export function StockPreviewFitStatus({
  fitReport,
  proposedFixes,
  onApplyFix,
}: Readonly<Props>): ReactNode {
  return (
    <FitDiagnosticAlert
      item={fitReport.item}
      issues={fitReport.issues}
      fallbackMessage="Themed text cannot fit in this motion."
      className={css.stockPreviewStatusFitAlert}
      actions={
        onApplyFix && proposedFixes.length > 0 ? (
          <ProposedFitFixesList fixes={proposedFixes} onApplyFix={onApplyFix} />
        ) : null
      }
    />
  );
}
