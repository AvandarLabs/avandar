import { quoteBlockText } from "$/agent/pageContext/agentBlockText.ts";

/**
 * A data page's name in a card line sent to a hosted model when the name
 * itself looks like personal data.
 */
export const REDACTED_DATA_PAGE_NAME = "Untitled dashboard";

/** What the user did with a data page card, as the agent hears it. */
export type DataPageCardOutcome =
  | { kind: "confirmed"; dataPageName: string; isUnsaved: boolean }
  | { kind: "cancelled" };

/**
 * One `<dashboard_card>` line telling the agent what the user did with a
 * block it proposed. `mask` hides personal values in the data page name
 * for a hosted model; an offline turn passes the name through.
 */
export function formatDataPageCardLine(
  outcome: DataPageCardOutcome,
  mask: (text: string) => string,
): string {
  if (outcome.kind === "cancelled") {
    return "<dashboard_card>Cancelled: nothing was added.</dashboard_card>";
  }
  const where = outcome.isUnsaved ? " in the open editor, not saved yet" : "";
  return `<dashboard_card>Confirmed: added to ${quoteBlockText(mask(outcome.dataPageName))}${where}.</dashboard_card>`;
}
