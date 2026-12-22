import { quoteBlockText } from "$/agent/pageContext/agentBlockText.ts";

/**
 * A dashboard's name in a card line sent to a hosted model when the name
 * itself looks like personal data.
 */
export const REDACTED_DASHBOARD_NAME = "Untitled dashboard";

/** What the user did with a dashboard card, as the agent hears it. */
export type DashboardCardOutcome =
  | {
      kind: "confirmed";
      dashboardName: string;
      /** Already model-safe identity, such as an opaque hosted alias. */
      dashboardRef?: string;
      isUnsaved: boolean;
      operation?: "rename" | "insert";
      fallback?: boolean;
      unchanged?: boolean;
    }
  | { kind: "cancelled"; operation?: "rename" | "insert" };

/**
 * One `<dashboard_card>` line telling the agent what the user did with a
 * dashboard edit it proposed. `mask` hides personal values in the dashboard
 * name for a hosted model; rename lines omit the new name entirely.
 */
export function formatDashboardCardLine(
  outcome: DashboardCardOutcome,
  mask: (text: string) => string,
): string {
  if (outcome.kind === "cancelled") {
    return outcome.operation === "rename"
      ? "<dashboard_card>Cancelled: dashboard was not renamed.</dashboard_card>"
      : "<dashboard_card>Cancelled: nothing was added.</dashboard_card>";
  }
  const reference = outcome.dashboardRef;
  const where = outcome.isUnsaved ? " in the open editor, not saved yet" : "";
  if (outcome.operation === "rename") {
    if (outcome.unchanged) {
      return outcome.isUnsaved
        ? `<dashboard_card>Confirmed: title matched the open editor draft while the editor had unsaved changes at confirmation time${reference ? ` for ${reference}` : ""}.</dashboard_card>`
        : `<dashboard_card>Confirmed: ${reference ?? "dashboard"} already had that title.</dashboard_card>`;
    }
    return `<dashboard_card>Confirmed: renamed ${reference ?? "dashboard"}${where}.</dashboard_card>`;
  }
  if (outcome.unchanged) {
    return outcome.isUnsaved
      ? `<dashboard_card>Confirmed: item on ${quoteBlockText(mask(outcome.dashboardName))} matched the open editor draft while the editor had unsaved changes at confirmation time.</dashboard_card>`
      : `<dashboard_card>Confirmed: already on ${quoteBlockText(mask(outcome.dashboardName))}.</dashboard_card>`;
  }
  const fallbackNote = outcome.fallback
    ? " (anchor missing, appended at bottom)"
    : "";
  return `<dashboard_card>Confirmed: added to ${quoteBlockText(mask(outcome.dashboardName))}${where}${fallbackNote}.</dashboard_card>`;
}
