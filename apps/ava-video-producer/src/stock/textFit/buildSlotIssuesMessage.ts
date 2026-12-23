import type { TextSlotIssue } from "../contracts/stockTextLayout/stockTextLayout.types";

/** Joins slot issues into the message a failed drawing-time check throws. */
export function buildSlotIssuesMessage(
  issues: readonly TextSlotIssue[],
): string {
  return issues
    .map((issue) => {
      return `${issue.item}/${issue.slotId}: ${issue.reason}`;
    })
    .join("\n");
}
