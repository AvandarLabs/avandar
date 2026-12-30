import { fetchWorkspaceSchema } from "@sbfn/chat/PostChatMessages/schema/fetchWorkspaceSchema.ts";
import {
  fetchDataPageMapCatalog,
  makeDataPageMapContextFromCatalog,
} from "@sbfn/chat/utils/loadDataPageMaps/loadDataPageMapsHelpers/loadDataPageMapsHelpers.ts";
import type { DataPageMapContext } from "$/agent/dataPageMaps/DataPageMaps/DataPageMaps.ts";
import type { ChatPageContext } from "$/models/chat/ChatPageContext/ChatPageContext.ts";
import type { AvaSupabaseClient } from "@sbfn/_shared/supabase.ts";
import type { WorkspaceChatSchema } from "@sbfn/chat/PostChatMessages/schema/fetchWorkspaceSchema.ts";

/**
 * Loads the schema and saved-map catalog one hosted chat turn needs.
 * Called by `PostChatMessages`.
 */
export async function loadChatTurnInputs(
  options: Readonly<{
    supabaseClient: AvaSupabaseClient;
    workspaceId: string;
    app: ChatPageContext.ChatApp;
    supportsDataPageMaps?: boolean;
  }>,
): Promise<{
  schema: WorkspaceChatSchema;
  dataPageMaps: DataPageMapContext | undefined;
}> {
  const shouldLoadMaps =
    options.supportsDataPageMaps === true && options.app !== "case-manager";
  const [schema, catalog] = await Promise.all([
    fetchWorkspaceSchema({
      supabaseClient: options.supabaseClient,
      workspaceId: options.workspaceId,
    }),
    shouldLoadMaps
      ? fetchDataPageMapCatalog({
          supabaseClient: options.supabaseClient,
          workspaceId: options.workspaceId,
        })
      : Promise.resolve(undefined),
  ]);
  return {
    schema,
    dataPageMaps: catalog
      ? makeDataPageMapContextFromCatalog({
          catalog,
          datasets: schema.datasets,
        })
      : undefined,
  };
}
