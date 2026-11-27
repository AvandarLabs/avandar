import { FontFitStatus } from "../../videoThemeEditor/FontFitStatus/FontFitStatus";
import type { FilmTextFitIssue } from "../textFit/filmTextFit.types";
import type { ReactNode } from "react";

type Props = {
  item: string;
  issues: FilmTextFitIssue[];
  fallbackMessage: string;
  className: string;
};

/**
 * Displays the primary current-item text-fit failure naming item, field, slot,
 * face, and required vs available space or unsupported code point.
 */
export function FitDiagnosticAlert(props: Readonly<Props>): ReactNode {
  const { item, issues, fallbackMessage, className } = props;
  const primary = issues[0];
  const formatted = primary
    ? FontFitStatus.formatFitDiagnostic(primary)
    : undefined;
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
      <strong>
        {formatted
          ? `Text fit error in ${formatted.item} (${formatted.field} · ${formatted.slotId})`
          : fallbackMessage}
      </strong>
      {formatted ? (
        <span>
          {`Face: ${formatted.face}. ${formatted.detail}. ${formatted.message}`}
        </span>
      ) : null}
    </div>
  );
}
