import { useLingui } from "@lingui/react/macro";
import { Skeleton, Text } from "@mantine/core";
import { IconLayoutDashboard } from "@tabler/icons-react";
import { clsx } from "clsx";
import { useId } from "react";
import classes from "@/components/ChatPanel/ChatThread/AgentDataPageBlockPart/AgentDataPageBlockPart.module.css";
import cardClasses from "@/components/RichText/Gadget/GadgetCard/GadgetCard.module.css";
import type { AgentDataPageBlockData } from "@/components/ChatPanel/ChatThread/AgentDataPageBlockPart/AgentDataPageBlock";
import type { ReactNode } from "react";

/**
 * Stands in for a card while its code loads: the card's frame and title,
 * with a body block as tall as the preview will be (a chart's preview is
 * taller than a text block's), so the message does not move when the card
 * arrives.
 */
export function AgentDataPageBlockPlaceholder({
  card,
}: {
  card: AgentDataPageBlockData;
}): ReactNode {
  const { t } = useLingui();
  const titleId = useId();
  return (
    <div
      role="group"
      aria-labelledby={titleId}
      aria-busy={true}
      className={clsx(cardClasses.card, classes.root)}
    >
      <div className={cardClasses.header}>
        <span className={cardClasses.iconTile}>
          <IconLayoutDashboard aria-hidden size={16} />
        </span>
        <Text id={titleId} fw={600} size="sm">
          {t`Add to dashboard`}
        </Text>
      </div>
      <div
        className={clsx(
          classes.body,
          card.block.kind === "DataViz" && classes.preview,
        )}
        data-testid="agent-data-page-block-placeholder-body"
      >
        <Skeleton h="100%" mih={48} />
      </div>
    </div>
  );
}
