import {
  ColumnSharingStore,
  useSharedDatasets,
} from "@/components/ChatPanel/ColumnSharingStore/ColumnSharingStore";
import { useCurrentUser } from "@/hooks/users/useCurrentUser";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { clearCachedColumnDetails } from "@/lib/agent/dataAgent/browser/readCachedColumnDetails/readCachedColumnDetails";
import type { SharedDataset } from "@/components/ChatPanel/ColumnSharingStore/ColumnSharingStore";

/**
 * The datasets the signed-in user shares columns of, and a function that
 * withdraws one: it forgets the agreement, stops the open conversation from
 * asking about the columns again, and deletes the values read from them.
 * Called by `SharedColumnsMenu`.
 */
export function useStopSharing(conversationId: string | undefined): {
  sharedDatasets: readonly SharedDataset[];
  stopSharing: (datasetId: string) => void;
} {
  const workspace = useCurrentWorkspace();
  const user = useCurrentUser();
  const identity = user
    ? { workspaceId: workspace.id, userId: user.id }
    : undefined;
  return {
    sharedDatasets: useSharedDatasets(identity),
    stopSharing: (datasetId) => {
      if (identity) {
        ColumnSharingStore.stopSharing({ identity, datasetId, conversationId });
        clearCachedColumnDetails({ owner: identity, tableName: datasetId });
      }
    },
  };
}
