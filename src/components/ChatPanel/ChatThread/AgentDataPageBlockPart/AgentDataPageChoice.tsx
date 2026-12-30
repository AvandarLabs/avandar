import { Text } from "@mantine/core";
import { AgentDataPagePicker } from "@/components/ChatPanel/ChatThread/AgentDataPageBlockPart/AgentDataPagePicker";
import type { AgentDataPageCandidate } from "@/lib/agent/dataAgent/dataPages/resolveAgentDataPageTarget";
import type { ReactNode } from "react";

/** The one data page the block goes to, or a picker among several. */
export function AgentDataPageChoice({
  candidates,
  pickedId,
  onPick,
}: {
  candidates: readonly AgentDataPageCandidate[];
  pickedId: string | undefined;
  onPick: (dataPageId: string) => void;
}): ReactNode {
  if (candidates.length === 1) {
    return (
      <Text size="sm" fw={500}>
        {candidates[0]!.name}
      </Text>
    );
  }
  return (
    <AgentDataPagePicker
      candidates={candidates}
      value={pickedId}
      onChange={onPick}
    />
  );
}
