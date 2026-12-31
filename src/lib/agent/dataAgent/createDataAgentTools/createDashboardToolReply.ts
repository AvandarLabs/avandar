import type { AgentToolResult } from "@earendil-works/pi-agent-core";

/** What a dashboard tool hands back to the model, and its outcome name. */
export type DashboardToolResult = AgentToolResult<{ outcome: string }>;

/**
 * Builds a dashboard tool's reply: the text the model reads, and the outcome
 * name tests and logs read. Used by the tools that add blocks to a dashboard
 * and rename it.
 */
export function createDashboardToolReply(
  options: Readonly<{
    text: string;
    outcome: string;
    flags?: Readonly<{ isError?: boolean; terminate?: boolean }>;
  }>,
): DashboardToolResult {
  return {
    content: [{ type: "text", text: options.text }],
    details: { outcome: options.outcome },
    ...options.flags,
  };
}
