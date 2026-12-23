import { TEXT_ISSUE_REASONS } from "../../textMetrics/textMetrics.constants";

/** Failure reasons reported by unified film and storyboard text preflight. */
export const FILM_TEXT_FIT_REASONS = [
  ...TEXT_ISSUE_REASONS,
  "stage-fit",
  "caption-fit",
  "invalid-storyboard",
] as const;
