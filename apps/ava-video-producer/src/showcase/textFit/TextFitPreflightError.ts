import type { FilmTextFitIssue, FilmTextFitReport } from "./filmTextFit.types";

/**
 * Structured preflight error carrying the complete `FilmTextFitReport` and
 * slot issues so CLI commands, HTTP routes, and renderers report the exact
 * same offending item, field, slot, and token path before drawing starts.
 */
export class TextFitPreflightError extends Error {
  readonly report: FilmTextFitReport;
  readonly issues: readonly FilmTextFitIssue[];

  /** Creates a preflight error from a failing text-fit report. */
  constructor(report: Readonly<FilmTextFitReport>) {
    const summary = report.issues
      .map((issue) => {
        return `${issue.item}: ${issue.field} (${issue.slotId}, ${issue.tokenPath}): ${issue.message}`;
      })
      .join("\n");
    super(summary || `${report.item}: themed text preflight failed`);
    this.name = "TextFitPreflightError";
    this.report = report;
    this.issues = report.issues;
  }
}
