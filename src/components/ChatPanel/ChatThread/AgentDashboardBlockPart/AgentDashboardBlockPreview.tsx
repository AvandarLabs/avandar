import { useLingui } from "@lingui/react/macro";
import { Stack, Text } from "@mantine/core";
import { AgentDashboardChartPreview } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/AgentDashboardChartPreview";
import { AgentDashboardTextPreview } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/AgentDashboardTextPreview";
import type { AgentDashboardBlockData } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/AgentDashboardBlock";
import type { Placement } from "@/views/DashboardApp/AvaPage/utils/applyDashboardEdit/applyDashboardEdit";
import type { ReactNode } from "react";

function usePlacementLabel(placement: Placement): string | undefined {
  const { t } = useLingui();
  if ("edge" in placement) {
    return placement.edge === "top" ? t`Placement: top` : undefined;
  }
  return placement.side === "before"
    ? t`Placement: before block #${placement.ordinal}`
    : t`Placement: after block #${placement.ordinal}`;
}

/** What the card would rename or add, as the dashboard would show it. */
export function AgentDashboardBlockPreview({
  card,
}: {
  card: AgentDashboardBlockData;
}): ReactNode {
  const { t } = useLingui();
  const placementLabel = usePlacementLabel(
    card.proposal.kind === "insert"
      ? card.proposal.placement
      : { edge: "bottom", fallback: false },
  );

  if (card.proposal.kind === "rename") {
    return (
      <Text size="sm" fw={500}>
        {t`New title: "${card.proposal.title}"`}
      </Text>
    );
  }
  const { block } = card.proposal;
  return (
    <Stack gap="xs">
      {placementLabel ? (
        <Text size="xs" c="dimmed">
          {placementLabel}
        </Text>
      ) : null}
      {block.kind === "DataViz" ? (
        <AgentDashboardChartPreview block={block} />
      ) : (
        <AgentDashboardTextPreview block={block} />
      )}
    </Stack>
  );
}
