import { useId, useState } from "react";
import { FontFitStatus } from "../../../videoThemeEditor/FontFitStatus/FontFitStatus";
import { CatalogErrorDetails } from "./CatalogErrorDetails/CatalogErrorDetails";
import css from "./MotionCatalogErrors.module.css";
import type { CatalogFitSnapshot } from "../../../videoThemeEditor/catalogFitReport/catalogFitReport.types";
import type { ReactNode } from "react";

type Props = Readonly<{
  report: CatalogFitSnapshot;
  onOpenExample: (presetId: string, fixtureId: string) => void;
}>;

/** Reports all built-in example failures on the Atlas page. */
export function MotionCatalogErrors({
  report,
  onOpenExample,
}: Props): ReactNode {
  const [isExpanded, setIsExpanded] = useState(false);
  const errorsId = useId();
  const hasFailures = report.failed > 0;
  if (report.total === 0 && !isExpanded) {
    return null;
  }
  return (
    <div className={css.motionCatalogErrors}>
      <div className={css.motionCatalogErrorsToolbar}>
        <p className={css.motionCatalogErrorsSummary}>
          {report.total > 0
            ? FontFitStatus.formatCatalogSummary(report)
            : "Waiting to check the built-in examples."}
        </p>
        {hasFailures || isExpanded ? (
          <button
            className={css.motionCatalogErrorsButton}
            type="button"
            aria-expanded={isExpanded}
            aria-controls={errorsId}
            onClick={() => {
              setIsExpanded((isOpen) => {
                return !isOpen;
              });
            }}
          >
            {isExpanded ? "Hide errors" : `View all errors (${report.failed})`}
          </button>
        ) : null}
      </div>
      <span className="sr-only" role="status">
        {report.isComplete && report.total > 0
          ? FontFitStatus.formatCatalogSummary(report)
          : ""}
      </span>
      <div id={errorsId} hidden={!isExpanded}>
        {isExpanded && hasFailures ? (
          <CatalogErrorDetails report={report} onOpenExample={onOpenExample} />
        ) : null}
      </div>
    </div>
  );
}
