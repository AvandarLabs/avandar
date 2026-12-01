import { FitDiagnosticAlert } from "../../../../../showcase/FitDiagnosticAlert";
import { ProposedFitFixesList } from "../../../../../videoThemeEditor/FitReportPanel/ProposedFitFixesList/ProposedFitFixesList";
import { formatCapabilityDiagnostic } from "../../../../../videoThemeEditor/FontFitStatus/capabilityIssues/capabilityIssueGuidance";
import css from "./StockPreviewStatus.module.css";
import type { VideoThemeIssue } from "../../../../../videoTheme/videoTheme.types";
import type { ProposedFitFix } from "../../../../../videoThemeEditor/FontFitStatus/proposedFitFixes/proposedFitFixes.types";
import type { StockPreviewFitState } from "../../useStockPreviewFitState";
import type { ReactNode } from "react";

const EMPTY_CAPABILITY_ISSUES: readonly VideoThemeIssue[] = [];
const EMPTY_PROPOSED_FIXES: readonly ProposedFitFix[] = [];

type Props = {
  fitState: StockPreviewFitState;
  capabilityIssues?: readonly VideoThemeIssue[];
  capabilityFixes?: readonly ProposedFitFix[];
  proposedFixes?: readonly ProposedFitFix[];
  onApplyFix?: (fix: ProposedFitFix) => void;
};

function _renderCapabilityAlert(
  options: Readonly<{
    issue: Readonly<VideoThemeIssue>;
    fixes: readonly ProposedFitFix[];
    onApplyFix?: (fix: ProposedFitFix) => void;
  }>,
): ReactNode {
  const diagnostic = formatCapabilityDiagnostic(options.issue);
  return (
    <div
      role="alert"
      className={css.stockPreviewStatusFitAlert}
      data-capability-error="true"
    >
      <strong>{diagnostic.headline}</strong>
      <span>{diagnostic.why}</span>
      <span>
        <strong>{"How to fix: "}</strong>
        {diagnostic.howToFix}
      </span>
      {options.onApplyFix && options.fixes.length > 0 ? (
        <ProposedFitFixesList
          fixes={options.fixes}
          onApplyFix={options.onApplyFix}
        />
      ) : null}
    </div>
  );
}

/**
 * Displays theme capability errors, stock motion fit diagnostics, font-load
 * errors, or loading status above the preview canvas.
 */
export function StockPreviewStatus({
  fitState,
  capabilityIssues = EMPTY_CAPABILITY_ISSUES,
  capabilityFixes = EMPTY_PROPOSED_FIXES,
  proposedFixes = EMPTY_PROPOSED_FIXES,
  onApplyFix,
}: Readonly<Props>): ReactNode {
  const primaryCapability = capabilityIssues[0];
  if (primaryCapability) {
    return _renderCapabilityAlert({
      issue: primaryCapability,
      fixes: capabilityFixes,
      onApplyFix,
    });
  }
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
