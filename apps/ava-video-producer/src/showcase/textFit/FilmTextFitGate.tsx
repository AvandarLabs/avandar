import { useMemo, type ReactNode } from "react";
import { getFilmTextFitReport } from "./getFilmTextFitReport";
import type { Film } from "../showcase.types";
import type { FilmTextFitIssue } from "./filmTextFit.types";

type Props = {
  film: Film;
  revision: string;
  children: ReactNode;
};

function _formatPrimaryIssue(
  issue: Readonly<FilmTextFitIssue> | undefined,
): string {
  if (!issue) {
    return "Themed text cannot fit in the selected composition.";
  }
  return `Text fit blocked (${issue.item} / ${issue.field} / ${issue.slotId} / ${issue.tokenPath}): ${issue.message}`;
}

/**
 * Refuses to mount live playback when a film fails themed text preflight,
 * rendering an accessible alert naming the offending item, field, slot, and
 * token path instead.
 */
export function FilmTextFitGate({
  film,
  revision,
  children,
}: Readonly<Props>): ReactNode {
  const fitReport = useMemo(() => {
    return getFilmTextFitReport({ film, revision });
  }, [film, revision]);
  if (!fitReport.ok) {
    const primary = fitReport.issues[0];
    return (
      <div
        role="alert"
        className="liveError"
        data-text-fit-error="true"
        data-text-fit-item={primary?.item ?? fitReport.item}
        data-text-fit-field={primary?.field ?? ""}
        data-text-fit-slot={primary?.slotId ?? ""}
        data-text-fit-token={primary?.tokenPath ?? ""}
      >
        {_formatPrimaryIssue(primary)}
      </div>
    );
  }
  return children;
}
