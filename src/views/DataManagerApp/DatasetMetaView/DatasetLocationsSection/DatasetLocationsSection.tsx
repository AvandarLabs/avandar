import { useSyncExternalStore } from "react";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { CurrentDatasetLocations } from "@/views/DataManagerApp/DatasetMetaView/DatasetLocationsSection/CurrentDatasetLocations";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { ReactNode } from "react";

type Props = {
  datasetId: Dataset.Id;
  /**
   * The action that opens the review of found locations, shown beside "Change
   * settings" while the locations are known. It must block its own entry
   * offline. Whatever invalidates the settings, such as saving them, a
   * finished run or a reconnect, unmounts it, so it must keep any open state
   * outside this slot.
   */
  reviewAction?: ReactNode;
};

/**
 * The Locations section of a dataset's page: how many addresses were located
 * and how well, what they were located with, and a prompt for addresses not
 * located yet. It draws nothing for a dataset that was never set up. Do not
 * render it for a virtual dataset, which cannot have locations of its own.
 */
export function DatasetLocationsSection({
  datasetId,
  reviewAction,
}: Readonly<Props>): ReactNode {
  const workspaceId = useCurrentWorkspace().id;
  const userId = useSyncExternalStore(
    LocationReadScope.subscribe,
    LocationReadScope.getAuthenticatedUserId,
  );
  // Another person, workspace or dataset starts over, because what was read
  // for the last one never restarts by itself. Lost access must not be part of
  // the key: reading again would be refused again, and so on without end.
  return userId === undefined ? null : (
    <CurrentDatasetLocations
      key={[userId, workspaceId, datasetId].join(":")}
      datasetId={datasetId}
      reviewAction={reviewAction}
    />
  );
}
