import { ProposedFitFixesList } from "../ProposedFitFixesList/ProposedFitFixesList";
import css from "./CurrentFitDiagnostics.module.css";
import type { FormattedFitDiagnostic } from "../../FontFitStatus/FontFitStatus.types";
import type { ProposedFitFix } from "../../FontFitStatus/proposedFitFixes/proposedFitFixes.types";
import type { ReactNode } from "react";

const EMPTY_PROPOSED_FIXES: readonly ProposedFitFix[] = [];

type Props = {
  diagnostics: FormattedFitDiagnostic[];
  totalCount: number;
  proposedFixes?: readonly ProposedFitFix[];
  onApplyFix?: (fix: ProposedFitFix) => void;
};

/**
 * Summarizes the active item's text-fit problems in plain language (what went
 * wrong, why, and how to fix it) with optional one-click suggested fixes.
 */
export function CurrentFitDiagnostics({
  diagnostics,
  totalCount,
  proposedFixes = EMPTY_PROPOSED_FIXES,
  onApplyFix,
}: Readonly<Props>): ReactNode {
  const primary = diagnostics[0];
  if (!primary) {
    return null;
  }
  const extraCount = Math.max(0, totalCount - 1);
  return (
    <div
      className={css.currentFitDiagnosticsAlert}
      role="alert"
      data-editor-fit-alert="true"
    >
      <strong className={css.currentFitDiagnosticsTitle}>
        {primary.headline}
      </strong>
      <p className={css.currentFitDiagnosticsText}>{primary.why}</p>
      <p className={css.currentFitDiagnosticsText}>
        <strong>{"How to fix: "}</strong>
        {primary.howToFix}
      </p>
      {onApplyFix && proposedFixes.length > 0 ? (
        <ProposedFitFixesList fixes={proposedFixes} onApplyFix={onApplyFix} />
      ) : null}
      <p className={css.currentFitDiagnosticsHint}>
        {extraCount > 0
          ? `${totalCount} text areas in this preview are affected. Settings to change are highlighted in red below.`
          : "The setting to change is highlighted in red below."}
      </p>
    </div>
  );
}
