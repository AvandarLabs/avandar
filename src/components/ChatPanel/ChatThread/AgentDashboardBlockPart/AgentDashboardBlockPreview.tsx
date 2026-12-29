import { match } from "ts-pattern";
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
  return match(card.block)
    .with({ kind: "DataViz" }, (block) => {
      return <AgentDashboardChartPreview block={block} />;
    })
    .with({ kind: "Map" }, (block) => {
      return <AgentDashboardMapPreview block={block} />;
    })
    .with({ kind: "HeadingBlock" }, (block) => {
      return <AgentDashboardTextPreview block={block} />;
    })
    .with({ kind: "ParagraphBlock" }, (block) => {
      return <AgentDashboardTextPreview block={block} />;
    })
    .with({ kind: "QuoteBlock" }, (block) => {
      return <AgentDashboardTextPreview block={block} />;
    })
    .with({ kind: "DividerBlock" }, (block) => {
      return <AgentDashboardTextPreview block={block} />;
    })
    .with({ kind: "CalloutBlock" }, (block) => {
      return <AgentDashboardTextPreview block={block} />;
    })
    .with({ kind: "ListBlock" }, (block) => {
      return <AgentDashboardTextPreview block={block} />;
    })
    .with({ kind: "CodeBlock" }, (block) => {
      return <AgentDashboardTextPreview block={block} />;
    })
    .with({ kind: "TableBlock" }, (block) => {
      return <AgentDashboardTextPreview block={block} />;
    })
    .with({ kind: "Card" }, (block) => {
      return <AgentDashboardTextPreview block={block} />;
    })
    .exhaustive();
}
