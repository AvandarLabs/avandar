import { useLingui } from "@lingui/react/macro";
import { Text } from "@mantine/core";
import classes from "@/components/ChatPanel/ChatThread/AgentDataPageBlockPart/AgentDataPageBlockPart.module.css";
import { AgentQueryResult } from "@/components/ChatPanel/ChatThread/AgentQueryResultPart/AgentQueryResult";
import { AgentQueryResultBody } from "@/components/ChatPanel/ChatThread/AgentQueryResultPart/AgentQueryResultBody";
import { useAgentQueryResultView } from "@/components/ChatPanel/ChatThread/AgentQueryResultPart/useAgentQueryResultView";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import type { AgentDataPageBlockData } from "@/components/ChatPanel/ChatThread/AgentDataPageBlockPart/AgentDataPageBlock";
import type { ReactNode } from "react";

type ChartBlock = Extract<
  AgentDataPageBlockData["block"],
  { kind: "DataViz" }
>;

/** A chart block's preview, drawn from its result as the result card is. */
export function AgentDataPageChartPreview({
  block,
}: {
  block: ChartBlock;
}): ReactNode {
  const { t } = useLingui();
  const workspace = useCurrentWorkspace();
  const view = useAgentQueryResultView(
    AgentQueryResult.create({
      sql: block.sql,
      chart: block.vizType,
      title: block.prompt,
    }),
    workspace.id,
  );
  const isEmpty = view.status === "ready" && view.data.length === 0;
  return (
    <div
      className={classes.preview}
      aria-busy={view.status === "loading" ? true : undefined}
    >
      {isEmpty ? (
        <Text size="sm" c="dimmed">
          {t`This chart has no rows yet.`}
        </Text>
      ) : (
        <AgentQueryResultBody view={view} />
      )}
    </div>
  );
}
