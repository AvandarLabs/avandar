import { buildDataAgentProxyContext } from "@sbfn/chat/PostAgentStream/buildDataAgentProxyContext.ts";
import { loadDataAgentDatasets } from "@sbfn/chat/PostAgentStream/loadDataAgentDatasets.ts";
import { loadInstalledPluginAiTools } from "@sbfn/chat/PostAgentStream/loadInstalledPluginAiTools.ts";
import {
  fetchDataPageMapCatalog,
  makeDataPageMapContextFromCatalog,
} from "@sbfn/chat/utils/loadDataPageMaps/loadDataPageMapsHelpers/loadDataPageMapsHelpers.ts";
import type { DataAgentPromptId } from "$/agent/dataAgent/dataAgentTools.ts";
import type { Context } from "@earendil-works/pi-ai";
import type { AvaSupabaseClient } from "@sbfn/_shared/supabase.ts";

type LoadAgentStreamContextOptions = {
  supabaseClient: AvaSupabaseClient;
  workspaceId: string;
  promptId: DataAgentPromptId;
  clientMessages: readonly unknown[];
  today?: string;
  conversationDatasetIds?: readonly string[];
};

/**
 * Loads the datasets, plugin tools, and saved maps one agent-stream turn
 * needs. Called by `PostAgentStream`.
 */
export async function loadAgentStreamContext(
  options: Readonly<LoadAgentStreamContextOptions>,
): Promise<Context> {
  const [datasets, pluginTools, catalog] = await Promise.all([
    loadDataAgentDatasets({
      supabaseClient: options.supabaseClient,
      workspaceId: options.workspaceId,
    }),
    loadInstalledPluginAiTools({
      supabaseClient: options.supabaseClient,
      workspaceId: options.workspaceId,
    }),
    options.promptId === "data-agent-v7"
      ? fetchDataPageMapCatalog({
          supabaseClient: options.supabaseClient,
          workspaceId: options.workspaceId,
        })
      : Promise.resolve(undefined),
  ]);
  const dataPageMaps = catalog
    ? makeDataPageMapContextFromCatalog({ catalog, datasets })
    : undefined;
  return buildDataAgentProxyContext({
    clientMessages: options.clientMessages,
    datasets,
    today: options.today ?? new Date().toISOString().slice(0, 10),
    promptId: options.promptId,
    pluginTools,
    dataPageMaps,
    conversationDatasetIds: options.conversationDatasetIds,
  });
}
