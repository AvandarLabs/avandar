import { Text } from "@mantine/core";
import { AgentDashboardPicker } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/AgentDashboardPicker";
import type { AgentDashboardCandidate } from "@/lib/agent/dataAgent/dashboards/getAgentDashboardTargetFromOptions";
import type { ReactNode } from "react";

/** The one dashboard the block goes to, or a picker among several. */
export function AgentDashboardChoice({
  candidates,
  pickedId,
  onPick,
}: {
  candidates: readonly AgentDashboardCandidate[];
  pickedId: string | undefined;
  onPick: (dashboardId: string) => void;
}): ReactNode {
  if (candidates.length === 1) {
    return (
      <Text size="sm" fw={500}>
        {candidates[0]!.name}
      </Text>
    );
  }
  return (
    <AgentDashboardPicker
      candidates={candidates}
      value={pickedId}
      onChange={onPick}
    />
  );
}
