import { FontFitStatus } from "../../../videoThemeEditor/FontFitStatus/FontFitStatus";
import css from "./MotionCatalogErrors.module.css";
import type { CatalogFitSnapshot } from "../../../videoThemeEditor/catalogFitReport/catalogFitReport.types";
import type { ReactNode } from "react";

type Props = {
  report: CatalogFitSnapshot;
  isExpanded: boolean;
  errorsId: string;
  onToggle: () => void;
};

/** The catalog summary line and the button that shows or hides the errors. */
export function CatalogErrorsToolbar({
  report,
  isExpanded,
  errorsId,
  onToggle,
}: Readonly<Props>): ReactNode {
  return (
    <div className={css.motionCatalogErrorsToolbar}>
      <p className={css.motionCatalogErrorsSummary}>
        {report.total > 0
          ? FontFitStatus.formatCatalogSummary(report)
          : "Waiting to check the built-in examples."}
      </p>
      {report.failed > 0 || isExpanded ? (
        <button
          className={css.motionCatalogErrorsButton}
          type="button"
          aria-expanded={isExpanded}
          aria-controls={errorsId}
          onClick={onToggle}
        >
          {isExpanded ? "Hide errors" : `View all errors (${report.failed})`}
        </button>
      ) : null}
    </div>
  );
}
