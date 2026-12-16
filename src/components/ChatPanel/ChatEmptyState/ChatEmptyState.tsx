import { useThreadRuntime } from "@assistant-ui/react";
import { getRandomItem, matchLiteral, where } from "@avandar/utils";
import { useLingui } from "@lingui/react/macro";
import { Badge, Stack, Title } from "@mantine/core";
import { useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { DatasetColumnClient } from "@/clients/datasets/DatasetColumnClient";
import { ChatEmptyStateDescription } from "@/components/ChatPanel/ChatEmptyState/ChatEmptyStateDescription";
import { ChatEmptyStateSuggestions } from "@/components/ChatPanel/ChatEmptyState/ChatEmptyStateSuggestions";
import { useChatSuggestions } from "@/components/ChatPanel/ChatEmptyState/useChatSuggestions";
import { useChatPageContext } from "@/components/ChatPanel/useChatPageContext";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { DataExplorerStateManager } from "@/views/DataExplorerApp/DataExplorerStateManager/DataExplorerStateManager";
import css from "./ChatEmptyState.module.css";
import type { ChatPageContext } from "$/models/chat/ChatPageContext/ChatPageContext";
import type { Workspace } from "$/models/Workspace/Workspace";

function useEmptyStateCopy(app: ChatPageContext.ChatApp) {
  const { t } = useLingui();
  const pageLabel = matchLiteral(app, {
    "data-explorer": t`Data Explorer`,
    "data-sources": t`Data Sources`,
    dashboards: t`Dashboards`,
    "case-manager": t`Case Manager`,
    other: t`Avandar`,
  });
  const heading =
    app === "dashboards"
      ? t`Build a chart in chat`
      : app === "case-manager"
        ? t`Design case types in chat`
        : t`Ask about your data`;
  return { pageLabel, heading };
}

function useEmptyStateSuggestions({
  app,
  workspaceId,
}: {
  app: ChatPageContext.ChatApp;
  workspaceId: Workspace.Id;
}): readonly string[] {
  const queryClient = useQueryClient();
  const { openDataset } = DataExplorerStateManager.useState();
  const [datasets] = DatasetClient.useGetAll(
    where("workspace_id", "eq", workspaceId),
  );
  const suggestionTarget = useMemo(() => {
    const randomDataset = getRandomItem(datasets ?? []);
    return openDataset
      ? { datasetId: openDataset.datasetId, name: openDataset.name }
      : randomDataset
        ? { datasetId: randomDataset.id, name: randomDataset.name }
        : undefined;
  }, [datasets, openDataset]);
  const [datasetColumns] = DatasetColumnClient.useGetAll({
    ...where("dataset_id", "eq", suggestionTarget?.datasetId),
    useQueryOptions: { enabled: suggestionTarget !== undefined },
  });

  return useChatSuggestions({
    app,
    columns: datasetColumns,
    queryClient,
    suggestionTarget,
    workspaceId,
  });
}

/**
 * Empty-state shown above the composer when the thread has no messages yet.
 * Shows the current page context as a chip and starter prompts when available.
 */
export function ChatEmptyState(): React.ReactNode {
  const context = useChatPageContext();
  const workspace = useCurrentWorkspace();
  const threadRuntime = useThreadRuntime();
  const { pageLabel, heading } = useEmptyStateCopy(context.app);
  const suggestions = useEmptyStateSuggestions({
    app: context.app,
    workspaceId: workspace.id,
  });

  const onSelectPrompt = (text: string): void => {
    threadRuntime?.append({
      role: "user",
      content: [{ type: "text", text }],
    });
  };

  return (
    <Stack gap="md" className={css.chatEmptyState}>
      <Stack gap="xs" align="flex-start">
        <Badge
          variant="light"
          color="neutral"
          radius="sm"
          size="sm"
          tt="none"
          fw={500}
        >
          {pageLabel}
        </Badge>
        <Title order={3} size="lg" fw={650} c="neutral.9" lh={1.3}>
          {heading}
        </Title>
        <ChatEmptyStateDescription
          app={context.app}
          workspaceSlug={workspace.slug}
        />
      </Stack>
      <ChatEmptyStateSuggestions
        suggestions={suggestions}
        onSelectPrompt={onSelectPrompt}
      />
    </Stack>
  );
}
