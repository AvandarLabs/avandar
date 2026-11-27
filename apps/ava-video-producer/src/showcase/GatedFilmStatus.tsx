import { FitDiagnosticAlert } from "./FitDiagnosticAlert/FitDiagnosticAlert";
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
export function GatedFilmStatus(props: Readonly<Props>): ReactNode {
  if (!props.fitOk) {
    return (
      <FitDiagnosticAlert
        item={props.item}
        issues={props.issues}
        fallbackMessage="Themed text cannot fit in the selected composition."
        className="liveFitDiagnostics"
      />
    );
  }
  if (props.fontStatus === "error") {
    return (
      <p className="liveError" role="alert">
        {props.fontMessage}
      </p>
    );
  }
  if (props.fontStatus === "loading") {
    return (
      <p className="liveError" role="status" aria-busy="true">
        Loading local fonts...
      </p>
    );
  }
  return null;
}
