import { Trans, useLingui } from "@lingui/react/macro";
import { Group, Loader, Stack, Text, Title } from "@mantine/core";
import { modals } from "@mantine/modals";
import { useMemo, useState } from "react";
import { buildConsentAuditCsv } from "@/clients/privacy/buildConsentAuditCsv/buildConsentAuditCsv";
import { ConsentAuditEntryClient } from "@/clients/privacy/ConsentAuditEntryClient/ConsentAuditEntryClient";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { notifySuccess } from "@/utils/notifications/notify";
import { ConsentLogTable } from "./ConsentLogTable";
import { ConsentLogToolbar } from "./ConsentLogToolbar";
import type { ConsentFilterValue } from "./ConsentLogToolbar";
import type { ConsentAuditEntry } from "@/models/privacy/ConsentAuditEntry/ConsentAuditEntry";
import type { Dispatch, SetStateAction } from "react";

/** Returns localized labels for consent decisions. */
function useDecisionLabels(): Record<ConsentAuditEntry.T["decision"], string> {
  const { t } = useLingui();
  return {
    approved: t`Approved`,
    used_suggestion: t`Used suggestion`,
    cancelled: t`Cancelled`,
    edited: t`Edited`,
  };
}

/** Returns localized labels for consent contexts. */
function useContextLabels(): Record<ConsentAuditEntry.T["context"], string> {
  const { t } = useLingui();
  return {
    user_message_text: t`Chat message`,
    clarification_answer: t`Clarification answer`,
    discovery_clarification: t`Discovery clarification`,
    generated_sql_assumptions: t`Generated SQL assumptions`,
    dictionary_suggestions: t`Dictionary suggestions`,
    find_locations: t`Finding locations`,
  };
}

function _downloadConsentAuditCsv(
  entries: readonly ConsentAuditEntry.T[],
): void {
  if (entries.length === 0) {
    return;
  }
  const csv = buildConsentAuditCsv([...entries]);
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `avandar-privacy-log-${new Date().toISOString().slice(0, 10)}.csv`;
  anchor.click();
  URL.revokeObjectURL(url);
}

type ConsentLogActions = {
  onDownloadCsv: () => void;
  onConfirmClear: () => void;
};

type ConsentLogState = {
  entries: ConsentAuditEntry.T[];
  filtered: ConsentAuditEntry.T[];
  isLoading: boolean;
  filter: ConsentFilterValue;
  setFilter: Dispatch<SetStateAction<ConsentFilterValue>>;
  decisionLabels: Record<ConsentAuditEntry.T["decision"], string>;
  contextLabels: Record<ConsentAuditEntry.T["context"], string>;
  onDownloadCsv: () => void;
  onConfirmClear: () => void;
};

function useConsentLogActions(
  entries: readonly ConsentAuditEntry.T[],
): ConsentLogActions {
  const { t } = useLingui();
  const workspace = useCurrentWorkspace();
  const [clearConsentLog] = ConsentAuditEntryClient.useClearConsentLog({
    queryToInvalidate: ConsentAuditEntryClient.QueryKeys.listConsentLog({
      workspaceId: workspace.id,
    }),
  });
  return {
    onDownloadCsv: () => {
      _downloadConsentAuditCsv(entries);
    },
    onConfirmClear: () => {
      modals.openConfirmModal({
        title: t`Clear privacy log`,
        children: (
          <Text size="sm">
            <Trans>
              Permanently delete all consent decisions on this device? This
              action cannot be undone, and the log on other devices is not
              affected.
            </Trans>
          </Text>
        ),
        labels: { confirm: t`Clear log`, cancel: t`Cancel` },
        confirmProps: { color: "red" },
        onConfirm: async () => {
          await clearConsentLog.async(undefined);
          notifySuccess(t`Privacy log cleared.`);
        },
      });
    },
  };
}

function useConsentLogState(): ConsentLogState {
  const workspace = useCurrentWorkspace();
  const [entries = [], isLoading] = ConsentAuditEntryClient.useListConsentLog({
    workspaceId: workspace.id,
  });
  const [filter, setFilter] = useState<ConsentFilterValue>("all");
  const decisionLabels = useDecisionLabels();
  const contextLabels = useContextLabels();
  const { onDownloadCsv, onConfirmClear } = useConsentLogActions(entries);
  const filtered = useMemo(() => {
    return filter === "all"
      ? entries
      : entries.filter((entry) => {
          return entry.decision === filter;
        });
  }, [entries, filter]);

  return {
    entries,
    filtered,
    isLoading,
    filter,
    setFilter,
    decisionLabels,
    contextLabels,
    onDownloadCsv,
    onConfirmClear,
  };
}

/** Renders consent decisions recorded on the current device. */
export function ConsentLogPanel(): React.ReactNode {
  const state = useConsentLogState();

  if (state.isLoading) {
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
          <Trans>Privacy log</Trans>
        </Title>
        <Text size="sm" c="dimmed">
          <Trans>
            A local record of every time you approved (or cancelled) sending
            data from this workspace to an outside service, such as an AI
            provider or the service that finds locations. Last 90 days, stored
            on this device only.
          </Trans>
        </Text>
      </Stack>
      <ConsentLogToolbar
        filter={state.filter}
        onFilterChange={state.setFilter}
        hasEntries={state.entries.length > 0}
        onDownloadCsv={state.onDownloadCsv}
        onConfirmClear={state.onConfirmClear}
      />
      <ConsentLogTable
        entries={state.filtered}
        contextLabels={state.contextLabels}
        decisionLabels={state.decisionLabels}
      />
    </Stack>
  );
}
