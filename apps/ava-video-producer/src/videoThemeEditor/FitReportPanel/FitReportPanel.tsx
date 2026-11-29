import { FontFitStatus } from "../FontFitStatus/FontFitStatus";
import { CurrentFitDiagnostics } from "./CurrentFitDiagnostics/CurrentFitDiagnostics";
import css from "./FitReportPanel.module.css";
import type { FilmTextFitIssue } from "../../showcase/textFit/filmTextFit.types";
import type { CatalogFitSnapshot } from "../catalogFitReport/catalogFitReport.types";
import type { ThemeSavePolicy } from "../FontFitStatus/FontFitStatus.types";
import type { ReactNode } from "react";

type Props = {
  currentFitIssues: readonly FilmTextFitIssue[];
  catalogReport: CatalogFitSnapshot;
  savePolicy: ThemeSavePolicy;
};

const MAX_DISPLAYED_ISSUES = 3;

/**
 * Displays current-item text-fit diagnostics first, save-with-warning notices
 * for fit-only failures, and background shipped-fixture catalog counts.
 */
export function FitReportPanel({
  currentFitIssues,
  catalogReport,
  savePolicy,
}: Readonly<Props>): ReactNode {
  const diagnostics = currentFitIssues
    .slice(0, MAX_DISPLAYED_ISSUES)
    .map(FontFitStatus.formatFitDiagnostic);
  const hasCatalog = catalogReport.total > 0;
  if (diagnostics.length === 0 && !savePolicy.hasFitWarning && !hasCatalog) {
    return null;
  }
  return (
    <div className={css.fitReportPanel}>
      <CurrentFitDiagnostics diagnostics={diagnostics} />
      {savePolicy.hasFitWarning && savePolicy.warningMessage ? (
        <p
          className={css.fitReportPanelWarning}
          role="status"
          data-fit-save-warning="true"
        >
          {savePolicy.warningMessage}
        </p>
      ) : null}
      {hasCatalog ? (
        <p
          className={css.fitReportPanelCatalog}
          role="status"
          aria-live="polite"
          data-catalog-fit-report="true"
        >
          {`Shipped catalog fixtures: ${catalogReport.checked} checked · ${catalogReport.pending} pending · ${catalogReport.failed} failed (arbitrary user content is not pre-tested).`}
        </p>
      ) : null}
    </div>
  );
}
