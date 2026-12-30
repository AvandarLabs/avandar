import { FitDiagnosticAlert } from "./FitDiagnosticAlert";
import type { FilmTextFitIssue } from "./textFit/filmTextFit.types";
import type { ReactNode } from "react";

type Props = {
  fitOk: boolean;
  item: string;
  issues: FilmTextFitIssue[];
  fontStatus: "loading" | "ready" | "error";
  fontMessage?: string;
};

/**
 * Surfaces fit diagnostics, font-load failures, or font loading status above
 * the live film player stage.
 */
export function GatedFilmStatus({
  fitOk,
  item,
  issues,
  fontStatus,
  fontMessage,
}: Readonly<Props>): ReactNode {
  if (!fitOk) {
    return (
      <FitDiagnosticAlert
        item={item}
        issues={issues}
        fallbackMessage="Themed text cannot fit in the selected composition."
        className="liveFitDiagnostics"
      />
    );
  }
  if (fontStatus === "error") {
    return (
      <p className="liveError" role="alert">
        {fontMessage}
      </p>
    );
  }
  if (fontStatus === "loading") {
    return (
      <p className="liveError" role="status" aria-busy="true">
        Loading local fonts...
      </p>
    );
  }
  return null;
}
