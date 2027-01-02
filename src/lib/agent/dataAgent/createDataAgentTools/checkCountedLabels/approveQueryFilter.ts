import { checkCountedLabels } from "@/lib/agent/dataAgent/createDataAgentTools/checkCountedLabels/checkCountedLabels";
import type { CountedLabelsCheck } from "@/lib/agent/dataAgent/createDataAgentTools/checkCountedLabels/checkCountedLabels";
import type { DataAgentHost } from "@/lib/agent/dataAgent/DataAgentHost";
import type { DataAgentRunState } from "@/lib/agent/dataAgent/DataAgentRunState";

/** The shared labels a query uses, for the answer to name. */
export type QueryLabelUse = Pick<
  Extract<CountedLabelsCheck, { kind: "ready" }>,
  "countedColumns" | "unreadLabels"
>;

/** Whether a query may run, or what the model reads instead. */
export type QueryFilterApproval =
  | { kind: "approved"; labelUse: QueryLabelUse }
  | {
      kind: "stopped";
      text: string;
      outcome: "unreadable_filter" | "declined";
    };

/**
 * Checks a query's text values before it runs. The app must be able to tell
 * which shared labels it counts, and the user must approve any other value
 * it filters on. `declinedText` is what the model reads when they do not.
 * Called by `run_query` and `add_dashboard_block`.
 */
export async function approveQueryFilter(
  options: Readonly<{
    sql: string;
    host: DataAgentHost;
    state: DataAgentRunState;
    declinedText: string;
  }>,
): Promise<QueryFilterApproval> {
  const { host, declinedText } = options;
  const check = checkCountedLabels(options);
  if (check.kind === "needs_plain_filter") {
    return {
      kind: "stopped",
      text: check.message,
      outcome: "unreadable_filter",
    };
  }
  const isApproved = await host.approveValuesForModel({
    values: check.unsharedValues,
    reason: "query_filter",
  });
  const { countedColumns, unreadLabels } = check;
  return isApproved
    ? { kind: "approved", labelUse: { countedColumns, unreadLabels } }
    : { kind: "stopped", text: declinedText, outcome: "declined" };
}
