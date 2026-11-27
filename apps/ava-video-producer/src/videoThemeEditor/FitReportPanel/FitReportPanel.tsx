import {
  FontFitStatus,
  type FormattedFitDiagnostic,
  type ThemeSavePolicy,
} from "../fontFitStatus";
import css from "./FitReportPanel.module.css";
import type { FilmTextFitIssue } from "../../showcase/textFit/filmTextFit.types";
import type { CatalogFitSnapshot } from "../catalogFitReport/CatalogFitReport.types";
import type { ReactNode } from "react";

type Props = {
  currentFitIssues: readonly FilmTextFitIssue[];
  catalogReport: Readonly<CatalogFitSnapshot>;
  savePolicy: Readonly<ThemeSavePolicy>;
};

const MAX_DISPLAYED_ISSUES = 3;

function _renderCurrentDiagnostics(
  diagnostics: readonly FormattedFitDiagnostic[],
): ReactNode {
  if (diagnostics.length === 0) {
    return null;
  }
  return (
    <div
      className={css.fitReportAlert}
      role="alert"
      data-editor-fit-alert="true"
    >
      <strong>Current item text-fit issues</strong>
      <ul className={css.fitReportList}>
        {diagnostics.map((diagnostic) => {
          return (
            <li
              key={`${diagnostic.item}:${diagnostic.field}:${diagnostic.slotId}`}
            >
              {`${diagnostic.item} · ${diagnostic.field} (${diagnostic.slotId}) · ${diagnostic.face} · ${diagnostic.detail}`}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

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
      {_renderCurrentDiagnostics(diagnostics)}
      {savePolicy.hasFitWarning && savePolicy.warningMessage ? (
        <p
          className={css.fitReportWarning}
          role="status"
          data-fit-save-warning="true"
        >
          {savePolicy.warningMessage}
        </p>
      ) : null}
      {hasCatalog ? (
        <p
          className={css.fitReportCatalog}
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
