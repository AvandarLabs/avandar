import { FontFitStatus } from "../videoThemeEditor/FontFitStatus/FontFitStatus";
import type { FilmTextFitIssue } from "./textFit/filmTextFit.types";
import type { ReactNode } from "react";

type Props = {
  item: string;
  issues: FilmTextFitIssue[];
  fallbackMessage: string;
  className: string;
  /** Optional browser-only actions such as one-click Apply fix buttons. */
  actions?: ReactNode;
};

/**
 * Displays the primary current-item text-fit failure naming item, field, slot,
 * face, and required vs available space or unsupported code point, alongside
 * optional follow-up actions.
 */
export function FitDiagnosticAlert({
  item,
  issues,
  fallbackMessage,
  className,
  actions,
}: Readonly<Props>): ReactNode {
  const primary = issues[0];
  const formatted = primary
    ? FontFitStatus.formatFitDiagnostic(primary)
    : undefined;
  const extraCount = Math.max(0, issues.length - 1);
  return (
    <div
      role="alert"
      className={className}
      data-text-fit-error="true"
      data-text-fit-item={primary?.item ?? item}
      data-text-fit-field={primary?.field ?? ""}
      data-text-fit-slot={primary?.slotId ?? ""}
      data-text-fit-token={primary?.tokenPath ?? ""}
    >
      <strong>{formatted ? formatted.headline : fallbackMessage}</strong>
      {formatted ? (
        <>
          <span>{formatted.why}</span>
          <span>
            <strong>{"How to fix: "}</strong>
            {formatted.howToFix}
          </span>
          {extraCount > 0 ? (
            <span>
              {`${extraCount} more text ${extraCount === 1 ? "area is" : "areas are"} affected. Highlighted settings in Design tokens show what to adjust.`}
            </span>
          ) : null}
        </>
      ) : null}
      {actions}
    </div>
  );
}
