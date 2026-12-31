import { readAgentPageContextWithLocalDashboard } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/buildAgentTurnInputs/buildAgentTurnInputs";
import { loadDataAgentDatasets } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/explorerQueryAndDatasets";
import { runUntilAborted } from "@/lib/utils/runUntilAborted";
import type { DataAgentDataset } from "$/agent/dataAgent/buildDataAgentSystemPrompt";
import type { AgentPageContext } from "$/agent/pageContext/AgentPageContext";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { AgentPageInputs } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/buildAgentTurnInputs/buildAgentTurnInputs";

type LocalDashboard = NonNullable<
  Awaited<ReturnType<typeof readAgentPageContextWithLocalDashboard>>
>["localDashboard"];

/** What a hosted or offline agent turn reads before it can be asked. */
export type DataAgentTurnContext = {
  datasets: readonly DataAgentDataset[];
  pageContext: AgentPageContext | undefined;
  /** The open dashboard with its real names, which stay on the device. */
  localDashboard: LocalDashboard | undefined;
};

type ReadDataAgentTurnContextOptions = {
  workspaceId: Workspace.Id;
  userId?: string;
  existingDatasets: readonly DataAgentDataset[] | undefined;
  page: Readonly<AgentPageInputs> | undefined;
  signal: AbortSignal | undefined;
};

/**
 * Reads the dataset list and page context for hosted and offline agent turns.
 * A stopped turn releases its wait immediately and cannot start a page read
 * after its dataset metadata finishes. Reads already started may finish.
 */
export async function readDataAgentTurnContext(
  options: Readonly<ReadDataAgentTurnContextOptions>,
): Promise<DataAgentTurnContext> {
  const { workspaceId, userId, existingDatasets, page, signal } = options;
  return runUntilAborted({
    signal,
    operation: async () => {
      const datasets =
        existingDatasets ?? (await loadDataAgentDatasets(workspaceId, userId));
      signal?.throwIfAborted();
      const pageRead = page
        ? await readAgentPageContextWithLocalDashboard({
            page,
            datasets,
            workspaceId,
          })
        : undefined;
      return {
        datasets,
        pageContext: pageRead?.pageContext,
        localDashboard: pageRead?.localDashboard,
      };
    },
  });
}
