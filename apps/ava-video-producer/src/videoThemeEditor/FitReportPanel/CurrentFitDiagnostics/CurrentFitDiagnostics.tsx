import css from "./CurrentFitDiagnostics.module.css";
import type { FormattedFitDiagnostic } from "../../FontFitStatus/FontFitStatus.types";
import type { ReactNode } from "react";

type Props = {
  diagnostics: FormattedFitDiagnostic[];
};

/**
 * Lists the active item's current text-fit failures above catalog summary
 * counts so offending slots stay immediately visible.
 */
export function CurrentFitDiagnostics({
  diagnostics,
}: Readonly<Props>): ReactNode {
  if (diagnostics.length === 0) {
    return null;
  }
  return (
    <div
      className={css.currentFitDiagnosticsAlert}
      role="alert"
      data-editor-fit-alert="true"
    >
      <strong>Current item text-fit issues</strong>
      <ul className={css.currentFitDiagnosticsList}>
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
