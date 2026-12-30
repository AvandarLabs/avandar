import { useLingui } from "@lingui/react/macro";
import { Radio, Stack } from "@mantine/core";
import { AgentDashboardCandidateOption } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/AgentDashboardCandidateOption";
import type { AgentDashboardCandidate } from "@/lib/agent/dataAgent/dashboards/getAgentDashboardTargetFromOptions";
import type { ReactNode } from "react";

/** Radio choices for a name that matches several dashboards. */
export function AgentDashboardPicker({
  candidates,
  value,
  onChange,
}: {
  candidates: readonly AgentDashboardCandidate[];
  value: string | undefined;
  onChange: (dashboardId: string) => void;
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
            <AgentDashboardCandidateOption
              key={candidate.id}
              candidate={candidate}
            />
          );
        })}
      </Stack>
    </Radio.Group>
  );
}
