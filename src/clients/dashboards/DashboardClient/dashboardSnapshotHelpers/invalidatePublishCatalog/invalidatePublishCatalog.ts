import { getIsOnline } from "@avandar/browser-utils";
import { where } from "@avandar/utils";
import { DataDictionaryCodeListClient } from "@/clients/dataDictionaries/DataDictionaryCodeListClient";
import { DictionaryBindingClient } from "@/clients/dataDictionaries/DictionaryBindingClient";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { DatasetColumnClient } from "@/clients/datasets/DatasetColumnClient";
import { ConceptClient } from "@/clients/ontology/ConceptClient";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import type { Workspace } from "$/models/Workspace/Workspace";

/** Marks workspace lists and column catalogs stale for snapshot queries. */
export async function invalidatePublishCatalog(
  workspaceId: Workspace.Id,
): Promise<void> {
  if (!getIsOnline()) {
    return;
  }
  const inWorkspace = where("workspace_id", "eq", workspaceId);
  await Promise.all([
    AvaQueryClient.invalidateQueries({
      queryKey: DatasetClient.QueryKeys.getAll(inWorkspace),
      exact: true,
      refetchType: "none",
    }),
    AvaQueryClient.invalidateQueries({
      queryKey: ConceptClient.QueryKeys.getAll(inWorkspace),
      exact: true,
      refetchType: "none",
    }),
    ...[
      DatasetColumnClient,
      DictionaryBindingClient,
      DataDictionaryCodeListClient,
    ].map((client) => {
      return AvaQueryClient.invalidateQueries({
        queryKey: [client.getClientName()],
        refetchType: "none",
      });
    }),
  ]);
}
