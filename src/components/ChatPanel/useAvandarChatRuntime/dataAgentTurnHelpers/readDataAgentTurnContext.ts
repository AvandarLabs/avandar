import { readAgentPageContext } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/buildAgentTurnInputs";
import { loadDataAgentDatasets } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/explorerQueryAndDatasets";
import { runUntilAborted } from "@/lib/utils/runUntilAborted";
import type { DataAgentDataset } from "$/agent/dataAgent/buildDataAgentSystemPrompt";
import type { AgentPageContext } from "$/agent/pageContext/AgentPageContext";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { AgentPageInputs } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/buildAgentTurnInputs";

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
): Promise<{
  datasets: readonly DataAgentDataset[];
  pageContext: AgentPageContext | undefined;
}> {
  const { workspaceId, userId, existingDatasets, page, signal } = options;
  return runUntilAborted({
    signal,
    operation: async () => {
      const datasets =
        existingDatasets ?? (await loadDataAgentDatasets(workspaceId, userId));
      signal?.throwIfAborted();
      const pageContext = page
        ? await readAgentPageContext(page, datasets, workspaceId)
        : undefined;
      return { datasets, pageContext };
    },
  });
}
