import { useLingui } from "@lingui/react/macro";
import { Radio, Stack } from "@mantine/core";
import { AgentDataPageCandidateOption } from "@/components/ChatPanel/ChatThread/AgentDataPageBlockPart/AgentDataPageCandidateOption";
import type { AgentDataPageCandidate } from "@/lib/agent/dataAgent/dataPages/resolveAgentDataPageTarget";
import type { ReactNode } from "react";

/** Radio choices for a name that matches several data pages. */
export function AgentDataPagePicker({
  candidates,
  value,
  onChange,
}: {
  candidates: readonly AgentDataPageCandidate[];
  value: string | undefined;
  onChange: (dataPageId: string) => void;
}): ReactNode {
  const { t } = useLingui();
  return (
    <Radio.Group
      value={value ?? null}
      onChange={onChange}
      label={t`Which dashboard?`}
    >
      <Stack gap="xs" mt="xs">
        {candidates.map((candidate) => {
          return (
            <AgentDataPageCandidateOption
              key={candidate.id}
              candidate={candidate}
            />
          );
        })}
      </Stack>
    </Radio.Group>
  );
}
