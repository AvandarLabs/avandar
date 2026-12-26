import type { FilmTextFitIssue } from "../../showcase/textFit/filmTextFit.types";

/**
 * Formatted fit diagnostic with both structured metadata and plain-language
 * explanation of what went wrong, why, and how to fix it.
 */
export type FormattedFitDiagnostic = {
  item: string;
  field: string;
  slotId: string;
  tokenPath: string;
  reason: FilmTextFitIssue["reason"];
  face: string;
  detail: string;
  message: string;
  headline: string;
  why: string;
  howToFix: string;
};

/** Save eligibility separating capability errors from content-fit warnings. */
export type ThemeSavePolicy = {
  canSave: boolean;
  blockReason?: "capability-invalid";
  hasFitWarning: boolean;
  warningMessage?: string;
};
