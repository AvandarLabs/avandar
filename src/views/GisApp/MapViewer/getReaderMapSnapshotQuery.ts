import { where } from "@avandar/utils";
import { VirtualDatasetClient } from "@/clients/datasets/source-datasets/VirtualDatasetClient";
import { loadReaderMapVirtualSnapshot } from "./loadReaderMapVirtualSnapshot";
import type { AvaMap } from "$/models/AvaMap/AvaMap";

type SnapshotInputs = Parameters<typeof loadReaderMapVirtualSnapshot>[0];

type Observed<T> = { data: T | undefined; dataUpdatedAt: number };

type Options = Pick<SnapshotInputs, "workspaceId" | "userId" | "rootIds"> & {
  mapId: AvaMap.Id;
  scope: readonly string[];
  datasets: Observed<SnapshotInputs["datasets"]>;
  concepts: Observed<SnapshotInputs["conceptSources"]>;
};

type SnapshotQuery = {
  queryKey: readonly unknown[];
  queryFn: () => ReturnType<typeof loadReaderMapVirtualSnapshot>;
};

/** Keys each snapshot by the observations that supplied its input metadata. */
export function getReaderMapSnapshotQuery({
  workspaceId,
  userId,
  mapId,
  scope,
  rootIds,
  datasets,
  concepts,
}: Readonly<Options>): SnapshotQuery {
  const inWorkspace = where("workspace_id", "eq", workspaceId);
  const queryKey = [
    ...VirtualDatasetClient.QueryKeys.getAll(inWorkspace),
    ...scope,
    mapId,
    datasets.dataUpdatedAt,
    concepts.dataUpdatedAt,
    rootIds,
  ];
  const queryFn = () => {
    return loadReaderMapVirtualSnapshot({
      workspaceId,
      userId,
      rootIds,
      datasets: datasets.data ?? [],
      conceptSources: concepts.data,
    });
  };
  return { queryKey, queryFn };
}
