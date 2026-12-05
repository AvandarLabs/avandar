import { Skeleton } from "@mantine/core";
import { clsx } from "clsx";
import { useId } from "react";
import { AGENT_QUERY_RESULT_DEFINITION } from "@/components/ChatPanel/ChatThread/AgentQueryResultPart/agentQueryResultDefinition";
import classes from "@/components/ChatPanel/ChatThread/AgentQueryResultPart/AgentQueryResultPart.module.css";
import cardClasses from "@/components/RichText/Gadget/GadgetCard/GadgetCard.module.css";
import { GadgetCardHeader } from "@/components/RichText/Gadget/GadgetCard/GadgetCardHeader";
import chipClasses from "@/components/RichText/Gadget/GadgetChip/GadgetChip.module.css";
import type { AgentQueryResultData } from "@/components/ChatPanel/ChatThread/AgentQueryResultPart/AgentQueryResult";
import type { ReactNode } from "react";

/**
 * Stands in for a result while its code loads: a card with the result
 * header and a body of the card's fixed height, or a chip-sized block, so
 * the message does not move when the result arrives.
 */
export function AgentQueryResultPlaceholder({
  result,
}: {
  result: AgentQueryResultData;
}): ReactNode {
  const titleId = useId();
  if (result.display === "link") {
    return (
      <Skeleton
        h="1.5em"
        w={120}
        display="inline-block"
        className={clsx(chipClasses.chip, classes.root)}
      />
    );
  }
  return (
    <div
      role="group"
      aria-labelledby={titleId}
      aria-busy={true}
      className={clsx(cardClasses.card, classes.root)}
    >
      <GadgetCardHeader
        definition={AGENT_QUERY_RESULT_DEFINITION}
        summary={{ status: "loading" }}
        titleId={titleId}
        menu={undefined}
      />
      <div
        className={classes.body}
        data-testid="agent-query-result-placeholder-body"
      >
        <Skeleton h="100%" />
      </div>
    </div>
  );
}
