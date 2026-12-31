import { WorkspaceQuerySession } from "@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import { COLUMN_DETAILS_QUERY_KEY } from "@/lib/agent/dataAgent/browser/ColumnDetailsCache/ColumnDetailsCache.constants";
import { readColumnDetails } from "@/lib/agent/dataAgent/columnDetails/readColumnDetails/readColumnDetails";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { ColumnDetails } from "@/lib/agent/dataAgent/columnDetails/ColumnDetails";
import type { ColumnDetailsRow } from "@/lib/agent/dataAgent/columnDetails/ColumnDetailsSql";
import type { ReadColumnDetailsRequest } from "@/lib/agent/dataAgent/DataAgentHost";

/** Whose cached details: one person's, in one workspace. */
type ColumnDetailsOwner = {
  workspaceId: Workspace.Id;
  userId: string | undefined;
};

function _makeDatasetKey({
  owner,
  tableName,
}: {
  owner: Readonly<ColumnDetailsOwner>;
  tableName: string;
}): unknown[] {
  return [
    COLUMN_DETAILS_QUERY_KEY,
    owner.workspaceId,
    owner.userId ?? "",
    tableName,
  ];
}

/**
 * Reads what a dataset's columns hold through the workspace query session,
 * and keeps the result while the tab is open, so a follow-up question does
 * not read the dataset again. It is never written to disk, because it may
 * hold values. `invalidateDatasetRowQueries` marks it stale when a
 * dataset's rows change.
 *
 * Called by the browser's data agent host. Returns the error's message when
 * the read fails.
 */
async function _read(
  options: Readonly<{
    request: Readonly<ReadColumnDetailsRequest>;
    owner: Readonly<ColumnDetailsOwner>;
  }>,
): Promise<ColumnDetails | { error: string }> {
  const { request, owner } = options;
  const { tableName, columns, includesLabels, signal } = request;
  try {
    return await AvaQueryClient.fetchQuery({
      queryKey: [
        ..._makeDatasetKey({ owner, tableName }),
        includesLabels,
        columns,
      ],
      queryFn: async () => {
        const details = await readColumnDetails({
          tableName,
          columns,
          includesLabels,
          runQuery: async (rawSql) => {
            const result =
              await WorkspaceQuerySession.runQuery<ColumnDetailsRow>({
                rawSql,
                workspaceId: owner.workspaceId,
                signal,
              });
            return result.data;
          },
        });
        if ("error" in details) {
          throw new Error(details.error);
        }
        return details;
      },
      meta: { persist: false },
      retry: false,
    });
  } catch (error) {
    return { error: error instanceof Error ? error.message : String(error) };
  }
}

/** Deletes a dataset's cached details, as stopping sharing does. */
function _clear(
  options: Readonly<{ owner: Readonly<ColumnDetailsOwner>; tableName: string }>,
): void {
  AvaQueryClient.removeQueries({
    queryKey: _makeDatasetKey({
      owner: options.owner,
      tableName: options.tableName,
    }),
  });
}

/**
 * The browser data agent's in-memory column details. The host reads through
 * this cache, and `useStopSharing` clears entries when consent is withdrawn.
 */
export const ColumnDetailsCache = {
  /** Reads a dataset's column details from this user's cache or DuckDB. */
  read: _read,

  /** Clears a dataset's column details for this user and workspace. */
  clear: _clear,
};
