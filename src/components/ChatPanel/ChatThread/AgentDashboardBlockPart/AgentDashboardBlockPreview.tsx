import { AgentDashboardChartPreview } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/AgentDashboardChartPreview";
import { AgentDashboardMapPreview } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/AgentDashboardMapPreview";
import { AgentDashboardTextPreview } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/AgentDashboardTextPreview";
import type { AgentDashboardBlockData } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/AgentDashboardBlock";
import type { ReactNode } from "react";

/** What the card would add, as the dashboard would show it. */
export function AgentDashboardBlockPreview({
  card,
}: {
  card: AgentDashboardBlockData;
}): ReactNode {
  if (card.block.kind === "DataViz") {
    return <AgentDashboardChartPreview block={card.block} />;
  }
  if (card.block.kind === "Map") {
    return <AgentDashboardMapPreview block={card.block} />;
  }
  return <AgentDashboardTextPreview block={card.block} />;
}
