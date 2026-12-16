import { lazy, Suspense } from "react";
import { AgentDashboardBlock } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/AgentDashboardBlock";
import { AgentDashboardBlockPlaceholder } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/AgentDashboardBlockPlaceholder";
import type { DataMessagePartProps } from "@assistant-ui/react";
import type { ReactNode } from "react";

const LazyAgentDashboardBlockPart = lazy(async () => {
  const module =
    await import("@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/AgentDashboardBlockPart");
  return { default: module.AgentDashboardBlockPart };
});

/**
 * The chat's `data` part renderer for the agent's dashboard cards. The card
 * draws charts, so its code (the chart libraries and the query hook) loads
 * the first time a card is shown, which keeps it out of the app shell's
 * bundle. A placeholder holds the card's place meanwhile.
 */
export function AgentDashboardBlockPartLazy(
  props: DataMessagePartProps,
): ReactNode {
  const card = AgentDashboardBlock.parse(props.data);
  if (!card) {
    return null;
  }
  return (
    <Suspense fallback={<AgentDashboardBlockPlaceholder card={card} />}>
      <LazyAgentDashboardBlockPart {...props} />
    </Suspense>
  );
}
