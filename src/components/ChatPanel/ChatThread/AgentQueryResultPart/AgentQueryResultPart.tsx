import { AgentQueryResult } from "@/components/ChatPanel/ChatThread/AgentQueryResultPart/AgentQueryResult";
import { AgentQueryResultCard } from "@/components/ChatPanel/ChatThread/AgentQueryResultPart/AgentQueryResultCard";
import { AgentQueryResultChip } from "@/components/ChatPanel/ChatThread/AgentQueryResultPart/AgentQueryResultChip";
import type { DataMessagePartProps } from "@assistant-ui/react";
import type { ReactNode } from "react";

export { AgentQueryResultBody } from "@/components/ChatPanel/ChatThread/AgentQueryResultPart/AgentQueryResultBody";

/**
 * A query the agent ran for the user, inside an assistant message: an
 * embed card with the live chart or table and an Open link to the Data
 * Explorer, or an inline chip. Reuses the gadget card and chip, so results
 * read like the dashboards and datasets linked in comments. Rendered by
 * `AgentQueryResultPartLazy`, which loads this module on first use.
 */
export function AgentQueryResultPart({
  data,
}: DataMessagePartProps): ReactNode {
  const result = AgentQueryResult.parse(data);
  if (!result) {
    return null;
  }
  return result.display === "link" ? (
    <AgentQueryResultChip result={result} />
  ) : (
    <AgentQueryResultCard result={result} />
  );
}
