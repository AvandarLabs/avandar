import { lazy, Suspense } from "react";
import { AgentDataPageBlock } from "@/components/ChatPanel/ChatThread/AgentDataPageBlockPart/AgentDataPageBlock";
import { AgentDataPageBlockPlaceholder } from "@/components/ChatPanel/ChatThread/AgentDataPageBlockPart/AgentDataPageBlockPlaceholder";
import type { DataMessagePartProps } from "@assistant-ui/react";
import type { ReactNode } from "react";

const LazyAgentDataPageBlockPart = lazy(async () => {
  const module =
    await import("@/components/ChatPanel/ChatThread/AgentDataPageBlockPart/AgentDataPageBlockPart");
  return { default: module.AgentDataPageBlockPart };
});

/**
 * The chat's `data` part renderer for the agent's data page cards. The card
 * draws charts, so its code (the chart libraries and the query hook) loads
 * the first time a card is shown, which keeps it out of the app shell's
 * bundle. A placeholder holds the card's place meanwhile.
 */
export function AgentDataPageBlockPartLazy(
  props: DataMessagePartProps,
): ReactNode {
  const card = AgentDataPageBlock.parse(props.data);
  if (!card) {
    return null;
  }
  return (
    <Suspense fallback={<AgentDataPageBlockPlaceholder card={card} />}>
      <LazyAgentDataPageBlockPart {...props} />
    </Suspense>
  );
}
