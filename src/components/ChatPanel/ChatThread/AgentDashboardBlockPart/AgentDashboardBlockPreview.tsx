import { AgentDashboardChartPreview } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/AgentDashboardChartPreview";
import { AgentDashboardTextPreview } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/AgentDashboardTextPreview";
import type { AgentDashboardBlockData } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/AgentDashboardBlock";
import type { ReactNode } from "react";

/** What the card would add, as the dashboard would show it. */
export function AgentDashboardBlockPreview({
  card,
}: {
  card: AgentDashboardBlockData;
}): ReactNode {
  return card.block.kind === "DataViz" ? (
    <AgentDashboardChartPreview block={card.block} />
  ) : (
    <AgentDashboardTextPreview block={card.block} />
  );
}
