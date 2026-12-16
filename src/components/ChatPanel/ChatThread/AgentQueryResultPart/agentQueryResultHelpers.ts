import { useLingui } from "@lingui/react/macro";
import { AGENT_QUERY_RESULT_DEFINITION } from "@/components/ChatPanel/ChatThread/AgentQueryResultPart/agentQueryResultDefinition";
import { AppLinks } from "@/config/AppLinks/AppLinks";
import type { AgentQueryResultData } from "@/components/ChatPanel/ChatThread/AgentQueryResultPart/AgentQueryResult";
import type { GadgetLinkTarget } from "@/components/RichText/Gadget/gadgetRegistry/gadgetRegistry";

/** Builds the Data Explorer link target carrying the result's SQL query. */
export function buildAgentQueryResultLink(
  result: AgentQueryResultData,
  workspaceSlug: string,
): GadgetLinkTarget {
  const link = AppLinks.dataExplorer(workspaceSlug);
  return { to: link.to, params: link.params, search: { sql: result.sql } };
}

/**
 * The title a result shows. Stored titles are never empty, but one of only
 * spaces would leave the card unnamed, so it falls back to the type label.
 */
export function useAgentQueryResultTitle(result: AgentQueryResultData): string {
  const { i18n } = useLingui();
  const title = result.title.trim();
  return title === "" ? i18n._(AGENT_QUERY_RESULT_DEFINITION.label) : title;
}
