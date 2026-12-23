import { ProposedFitFixesList } from "../ProposedFitFixesList/ProposedFitFixesList";
import css from "./CurrentFitDiagnostics.module.css";
import type { ProposedFitFix } from "../../FontFitStatus/proposedFitFixes/proposedFitFixes.types";
import type { ReactNode } from "react";

const EMPTY_PROPOSED_FIXES: readonly ProposedFitFix[] = [];

type PlainDiagnostic = Readonly<{
  headline: string;
  why: string;
  howToFix: string;
}>;

type Props = {
  diagnostics: readonly PlainDiagnostic[];
  totalCount: number;
  kind?: "fit" | "capability";
  proposedFixes?: readonly ProposedFitFix[];
  onApplyFix?: (fix: ProposedFitFix) => void;
};

/**
 * Summarizes active text-fit or theme capability problems in plain language
 * (what went wrong, why, and how to fix it) with optional one-click fixes.
 */
export function CurrentFitDiagnostics({
  diagnostics,
  totalCount,
  kind = "fit",
  proposedFixes = EMPTY_PROPOSED_FIXES,
  onApplyFix,
}: Readonly<Props>): ReactNode {
  const primary = diagnostics[0];
  if (!primary) {
    return null;
  }
  const extraCount = Math.max(0, totalCount - 1);
  const hint =
    kind === "capability"
      ? "The font or theme setting to change is highlighted in red below."
      : extraCount > 0
        ? `${totalCount} text areas in this preview are affected. Settings to change are highlighted in red below.`
        : "The setting to change is highlighted in red below.";
  return (
    <div
      className={css.currentFitDiagnosticsAlert}
      role="alert"
      data-editor-fit-alert={kind === "fit" ? "true" : undefined}
      data-editor-capability-alert={kind === "capability" ? "true" : undefined}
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
      <p className={css.currentFitDiagnosticsHint}>{hint}</p>
    </div>
  );
}
