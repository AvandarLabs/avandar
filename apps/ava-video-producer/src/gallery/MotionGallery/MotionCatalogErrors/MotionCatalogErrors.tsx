import { useId, useState } from "react";
import { FontFitStatus } from "../../../videoThemeEditor/FontFitStatus/FontFitStatus";
import { CatalogErrorDetails } from "./CatalogErrorDetails";
import { CatalogErrorsToolbar } from "./CatalogErrorsToolbar";
import css from "./MotionCatalogErrors.module.css";
import type { CatalogFitSnapshot } from "../../../videoThemeEditor/catalogFitReport/catalogFitReport.types";
import type { ReactNode } from "react";

type Props = {
  report: CatalogFitSnapshot;
  onOpenExample: (presetId: string, fixtureId: string) => void;
};

/** Reports all built-in example failures on the Atlas page. */
export function MotionCatalogErrors({
  report,
  onOpenExample,
}: Readonly<Props>): ReactNode {
  const [isExpanded, setIsExpanded] = useState(false);
  const errorsId = useId();
  if (report.total === 0 && !isExpanded) {
    return null;
  }
  return (
    <div className={css.motionCatalogErrors}>
      <CatalogErrorsToolbar
        report={report}
        isExpanded={isExpanded}
        errorsId={errorsId}
        onToggle={() => {
          setIsExpanded((isOpen) => {
            return !isOpen;
          });
        }}
      />
      <span className="sr-only" role="status">
        {report.isComplete && report.total > 0
          ? FontFitStatus.formatCatalogSummary(report)
          : ""}
      </span>
      <div id={errorsId} hidden={!isExpanded}>
        {isExpanded && report.failed > 0 ? (
          <CatalogErrorDetails report={report} onOpenExample={onOpenExample} />
        ) : null}
      </div>
    </div>
  );
}
