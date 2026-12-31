import { match } from "ts-pattern";
import { AgentDataPageChartPreview } from "@/components/ChatPanel/ChatThread/AgentDataPageBlockPart/AgentDataPageChartPreview";
import { AgentDataPageMapPreview } from "@/components/ChatPanel/ChatThread/AgentDataPageBlockPart/AgentDataPageMapPreview";
import { AgentDataPageTextPreview } from "@/components/ChatPanel/ChatThread/AgentDataPageBlockPart/AgentDataPageTextPreview";
import type { AgentDataPageBlockData } from "@/components/ChatPanel/ChatThread/AgentDataPageBlockPart/AgentDataPageBlock";
import type { ReactNode } from "react";

/** What the card would add, as the data page would show it. */
export function AgentDataPageBlockPreview({
  card,
}: {
  card: AgentDataPageBlockData;
}): ReactNode {
  return match(card.block)
    .with({ kind: "DataViz" }, (block) => {
      return <AgentDataPageChartPreview block={block} />;
    })
    .with({ kind: "Map" }, (block) => {
      return <AgentDataPageMapPreview block={block} />;
    })
    .with({ kind: "HeadingBlock" }, (block) => {
      return <AgentDataPageTextPreview block={block} />;
    })
    .with({ kind: "ParagraphBlock" }, (block) => {
      return <AgentDataPageTextPreview block={block} />;
    })
    .with({ kind: "QuoteBlock" }, (block) => {
      return <AgentDataPageTextPreview block={block} />;
    })
    .with({ kind: "DividerBlock" }, (block) => {
      return <AgentDataPageTextPreview block={block} />;
    })
    .with({ kind: "CalloutBlock" }, (block) => {
      return <AgentDataPageTextPreview block={block} />;
    })
    .with({ kind: "ListBlock" }, (block) => {
      return <AgentDataPageTextPreview block={block} />;
    })
    .with({ kind: "CodeBlock" }, (block) => {
      return <AgentDataPageTextPreview block={block} />;
    })
    .with({ kind: "TableBlock" }, (block) => {
      return <AgentDataPageTextPreview block={block} />;
    })
    .with({ kind: "Card" }, (block) => {
      return <AgentDataPageTextPreview block={block} />;
    })
    .exhaustive();
}
