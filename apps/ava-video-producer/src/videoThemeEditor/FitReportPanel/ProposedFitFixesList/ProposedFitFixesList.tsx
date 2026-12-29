import css from "./ProposedFitFixesList.module.css";
import type { ProposedFitFix } from "../../FontFitStatus/proposedFitFixes/proposedFitFixes.types";
import type { ReactNode } from "react";

type Props = Readonly<{
  fixes: readonly ProposedFitFix[];
  onApplyFix: (fix: ProposedFitFix) => void;
}>;

/**
 * Renders 2 to 3 one-click suggested token fixes inside a text-fit alert so
 * users can resolve typography issues without hunting through design tokens.
 */
export function ProposedFitFixesList({ fixes, onApplyFix }: Props): ReactNode {
  if (fixes.length === 0) {
    return null;
  }
  return (
    <div className={css.proposedFitFixesRoot} data-proposed-fixes-list="true">
      <span className={css.proposedFitFixesHeading}>{"Suggested fixes"}</span>
      <ul className={css.proposedFitFixesList}>
        {fixes.map((fix) => {
          return (
            <li key={fix.id} className={css.proposedFitFixesItem}>
              <span className={css.proposedFitFixesBody}>
                <strong className={css.proposedFitFixesTitle}>
                  {fix.title}
                </strong>
                <span className={css.proposedFitFixesDescription}>
                  {fix.description}
                </span>
              </span>
              <button
                type="button"
                className={css.proposedFitFixesButton}
                data-proposed-fix={fix.id}
                aria-label={`Apply fix: ${fix.title}`}
                onClick={() => {
                  onApplyFix(fix);
                }}
              >
                {"Apply fix"}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
