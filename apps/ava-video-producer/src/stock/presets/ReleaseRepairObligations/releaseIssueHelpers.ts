import type { Input } from "./ReleaseRepairObligations.schema";

/** A point on the page with the number it has among all points. */
export type NumberedIssue = {
  issue: Input["issues"][number];
  ordinal: number;
};

/**
 * The points shown on the page. They keep their own numbers when the resolved
 * ones are hidden.
 */
export function getVisibleReleaseIssueRowsFromInput({
  issues,
  showResolvedIssues,
}: Readonly<Input>): NumberedIssue[] {
  return issues
    .map((issue, index) => {
      return { issue, ordinal: index + 1 };
    })
    .filter(({ issue }) => {
      return issue.state === "open" || showResolvedIssues;
    });
}

/** Whether a point may stay open, because it has an owner and a date. */
export function isOpenFollowUp({
  state,
  releaseRole,
}: Readonly<Input["issues"][number]>): boolean {
  return state === "open" && releaseRole === "follow-up";
}
