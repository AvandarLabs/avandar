import { IconChartBar } from "@tabler/icons-react";
import { Link } from "@tanstack/react-router";
import { clsx } from "clsx";
import {
  buildAgentQueryResultLink,
  useAgentQueryResultTitle,
} from "@/components/ChatPanel/ChatThread/AgentQueryResultPart/agentQueryResultHelpers";
import classes from "@/components/ChatPanel/ChatThread/AgentQueryResultPart/AgentQueryResultPart.module.css";
import chipClasses from "@/components/RichText/Gadget/GadgetChip/GadgetChip.module.css";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import type { AgentQueryResultData } from "@/components/ChatPanel/ChatThread/AgentQueryResultPart/AgentQueryResult";
import type { ReactNode } from "react";

/** Inline link chip pointing to an agent query result in Data Explorer. */
export function AgentQueryResultChip({
  result,
}: {
  result: AgentQueryResultData;
}): ReactNode {
  const workspace = useCurrentWorkspace();
  const title = useAgentQueryResultTitle(result);
  return (
    <Link
      {...buildAgentQueryResultLink(result, workspace.slug)}
      className={clsx(chipClasses.chip, classes.root)}
    >
      <IconChartBar size={13} aria-hidden className={chipClasses.icon} />
      <span className={chipClasses.label}>{title}</span>
    </Link>
  );
}
