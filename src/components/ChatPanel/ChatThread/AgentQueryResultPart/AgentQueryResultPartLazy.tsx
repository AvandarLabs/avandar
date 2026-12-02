import { lazy, Suspense } from "react";
import { AgentQueryResult } from "@/components/ChatPanel/ChatThread/AgentQueryResultPart/AgentQueryResult";
import { AgentQueryResultPlaceholder } from "@/components/ChatPanel/ChatThread/AgentQueryResultPart/AgentQueryResultPlaceholder";
import type { DataMessagePartProps } from "@assistant-ui/react";
import type { ReactNode } from "react";

const LazyAgentQueryResultPart = lazy(async () => {
  const module =
    await import("@/components/ChatPanel/ChatThread/AgentQueryResultPart/AgentQueryResultPart");
  return { default: module.AgentQueryResultPart };
});

/**
 * The chat's `data` part renderer for agent query results. The result card
 * draws charts, so its code (the chart libraries and the query hook) loads
 * the first time a result is shown, which keeps it out of the app shell's
 * bundle. A placeholder of the same size holds the result's place meanwhile.
 */
export function AgentQueryResultPartLazy(
  props: DataMessagePartProps,
): ReactNode {
  const result = AgentQueryResult.parse(props.data);
  if (!result) {
    return null;
  }
  return (
    <Suspense fallback={<AgentQueryResultPlaceholder result={result} />}>
      <LazyAgentQueryResultPart {...props} />
    </Suspense>
  );
}
