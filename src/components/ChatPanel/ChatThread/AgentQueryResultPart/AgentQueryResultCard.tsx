import { clsx } from "clsx";
import { useId } from "react";
import { AgentQueryResultBody } from "@/components/ChatPanel/ChatThread/AgentQueryResultPart/AgentQueryResultBody";
import { AGENT_QUERY_RESULT_DEFINITION } from "@/components/ChatPanel/ChatThread/AgentQueryResultPart/agentQueryResultDefinition";
import {
  buildAgentQueryResultLink,
  useAgentQueryResultTitle,
} from "@/components/ChatPanel/ChatThread/AgentQueryResultPart/agentQueryResultHelpers";
import classes from "@/components/ChatPanel/ChatThread/AgentQueryResultPart/AgentQueryResultPart.module.css";
import { useAgentQueryResultView } from "@/components/ChatPanel/ChatThread/AgentQueryResultPart/useAgentQueryResultView";
import cardClasses from "@/components/RichText/Gadget/GadgetCard/GadgetCard.module.css";
import { GadgetCardHeader } from "@/components/RichText/Gadget/GadgetCard/GadgetCardHeader";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import type { AgentQueryResultData } from "@/components/ChatPanel/ChatThread/AgentQueryResultPart/AgentQueryResult";
import type { ReactNode } from "react";

/** Embedded card rendering an agent query result chart and Explorer link. */
export function AgentQueryResultCard({
  result,
}: {
  result: AgentQueryResultData;
}): ReactNode {
  const workspace = useCurrentWorkspace();
  const view = useAgentQueryResultView(result, workspace.id);
  const title = useAgentQueryResultTitle(result);
  const titleId = useId();
  return (
    <div
      role="group"
      aria-labelledby={titleId}
      aria-busy={view.status === "loading" ? true : undefined}
      className={clsx(cardClasses.card, classes.root)}
    >
      <GadgetCardHeader
        definition={AGENT_QUERY_RESULT_DEFINITION}
        summary={{
          status: "available",
          name: title,
          facts: [],
          link: buildAgentQueryResultLink(result, workspace.slug),
        }}
        titleId={titleId}
        menu={undefined}
      />
      <div className={classes.body}>
        <AgentQueryResultBody view={view} />
      </div>
    </div>
  );
}
