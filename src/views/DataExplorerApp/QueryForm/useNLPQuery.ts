import { useMutation } from "@avandar/query-hooks";
import { where } from "@avandar/utils";
import { APIClient } from "@/clients/APIClient";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { UseMutationResultTuple } from "@avandar/query-hooks";

type UseNLPQueryVariables = {
  prompt: string;
  signal?: AbortSignal;
};

/** Provides nlp query to calling components. */
export function useNLPQuery({
  workspaceId,
  onSuccess,
  onError,
}: {
  workspaceId: Workspace.Id;
  onError?: (error: Error, mutationVars: UseNLPQueryVariables) => void;
  onSuccess: (sql: string, mutationVars: UseNLPQueryVariables) => void;
}): UseMutationResultTuple<string, UseNLPQueryVariables> {
  return useMutation({
    mutationFn: async ({ prompt, signal }: UseNLPQueryVariables) => {
      const datasets = await DatasetClient.getAll(
        where("workspace_id", "eq", workspaceId),
      );
      const firstDataset = datasets[0];
      if (!firstDataset) {
        throw new Error("No datasets found");
      }

      signal?.throwIfAborted();
      const { sql } = await APIClient.get({
        signal,
        route: "queries/:workspaceId/generate",
        pathParams: {
          workspaceId: workspaceId,
        },
        queryParams: {
          prompt: prompt,
        },
      });
      return sql;
    },
    onSuccess,
    onError,
  });
}
