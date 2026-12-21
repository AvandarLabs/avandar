import { TextFitPreflightError } from "./TextFitPreflightError";
import type { FilmTextFitReport } from "./filmTextFit.types";

/**
 * Returns `report` when every slot fits, or throws `TextFitPreflightError`
 * before any staging, bundling, or frame capture begins.
 */
export function assertTextFitReport(
  report: Readonly<FilmTextFitReport>,
): FilmTextFitReport {
  if (!report.ok) {
    throw new TextFitPreflightError(report);
  }
  return report;
}
