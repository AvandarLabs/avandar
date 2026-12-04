import { useLingui } from "@lingui/react/macro";
import { Skeleton } from "@mantine/core";
import cardClasses from "@/components/RichText/Gadget/GadgetCard/GadgetCard.module.css";
import { VisualizationContainer } from "@/components/VisualizationContainer/VisualizationContainer";
import type { AgentQueryResultView } from "@/components/ChatPanel/ChatThread/AgentQueryResultPart/useAgentQueryResultView";
import type { ReactNode } from "react";

/**
 * A result card's body: the chart once the result is in, else its state.
 * Shared with the dashboard card, which previews a chart the same way.
 */
export function AgentQueryResultBody({
  view,
}: {
  view: AgentQueryResultView;
}): ReactNode {
  const { t } = useLingui();
  if (view.status === "loading") {
    return <Skeleton h="100%" data-testid="agent-query-result-skeleton" />;
  }
  if (view.status === "unavailable") {
    return (
      <p className={cardClasses.unavailableText}>
        {t`This result could not be loaded.`}
      </p>
    );
  }
  return (
    <VisualizationContainer
      columns={view.columns}
      rawColumns={view.rawColumns}
      data={view.data}
      dateColumns={view.dateColumns}
      vizConfig={view.vizConfig}
    />
  );
}
