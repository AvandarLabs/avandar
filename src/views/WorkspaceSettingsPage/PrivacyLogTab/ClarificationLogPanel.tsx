import { Trans, useLingui } from "@lingui/react/macro";
import { Group, Loader, Stack, Text, Title } from "@mantine/core";
import { ClarificationAuditEntryClient } from "@/clients/privacy/ClarificationAuditEntryClient/ClarificationAuditEntryClient";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { ClarificationLogTable } from "./ClarificationLogTable";
import type { ClarificationAuditEntry } from "@/models/privacy/ClarificationAuditEntry/ClarificationAuditEntry";

type ClarificationOutcome = ClarificationAuditEntry.T["outcome"];

/** Returns localized labels for clarification outcomes. */
function useOutcomeLabels(): Record<ClarificationOutcome, string> {
  const { t } = useLingui();
  return {
    answered: t`Answered`,
    cancelled: t`Cancelled`,
    cap_reached: t`Cap reached`,
    neutral_failure: t`Neutral failure`,
  };
}

/** Legacy rows written before "Let AI decide" was removed. */
function useLegacyOutcomeLabels(): Record<string, string> {
  const { t } = useLingui();
  return {
    let_ai_decide: t`Let AI decide (legacy)`,
  };
}

/** Renders clarification metadata recorded on the current device. */
export function ClarificationLogPanel(): React.ReactNode {
  const workspace = useCurrentWorkspace();
  const outcomeLabels = useOutcomeLabels();
  const legacyOutcomeLabels = useLegacyOutcomeLabels();
  const [entries = [], isLoading] =
    ClarificationAuditEntryClient.useListClarificationLog({
      arg: workspace.id,
    });

  if (isLoading) {
    return (
      <Group justify="center" py="xl">
        <Loader />
      </Group>
    );
  }

  return (
    <Stack gap="md">
      <Stack gap={4}>
        <Title order={4}>
          <Trans>Clarifications</Trans>
        </Title>
        <Text size="sm" c="dimmed">
          <Trans>
            A local record of every clarifying question the AI has asked in this
            workspace. Only metadata is stored — never the question text or your
            answer.
          </Trans>
        </Text>
      </Stack>
      <ClarificationLogTable
        entries={entries}
        outcomeLabels={outcomeLabels}
        legacyOutcomeLabels={legacyOutcomeLabels}
      />
    </Stack>
  );
}
