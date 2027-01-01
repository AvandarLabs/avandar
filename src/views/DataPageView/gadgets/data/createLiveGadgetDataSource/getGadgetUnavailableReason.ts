import { getIsOnline } from "@avandar/browser-utils";
import { AvaMapClient } from "@/clients/maps/AvaMapClient/AvaMapClient";
import { getDatasetIdsFromMapConfig } from "@/clients/maps/getDatasetIdsFromMapConfig/getDatasetIdsFromMapConfig";
import { getMissingSourceReasons } from "@/clients/workspaces/getMissingSourceReasons/getMissingSourceReasons";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import type { AvaMap } from "$/models/AvaMap/AvaMap";
import type { OpenedGadgetDescriptor } from "$/models/DataPage/gadgets/defineGadgetDescriptor/defineGadgetDescriptor";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";

async function _hasUnavailableMapData({
  maps,
  getDatasets,
}: Readonly<{
  maps: ReadonlyArray<Awaited<ReturnType<typeof AvaMapClient.getById>>>;
  getDatasets: () => ReturnType<typeof DatasetClient.getAll>;
}>): Promise<boolean> {
  const mapDatasetIds = maps.flatMap((map) => {
    return map?.config ? getDatasetIdsFromMapConfig(map.config) : [];
  });
  if (mapDatasetIds.length > 0) {
    const cachedDatasets = await getDatasets();
    const cachedIds = new Set(
      cachedDatasets.map((dataset) => {
        return dataset.id;
      }),
    );
    if (
      mapDatasetIds.some((id) => {
        return !cachedIds.has(id);
      })
    ) {
      return true;
    }
  }
  return false;
}

async function _getMissingSourceReason({
  workspaceId,
  missingDatasets,
  missingMaps,
}: Readonly<{
  workspaceId: Workspace.Id;
  missingDatasets: string[];
  missingMaps: string[];
}>): Promise<"deleted" | "restricted" | "failed" | undefined> {
  if (missingDatasets.length || missingMaps.length) {
    if (!getIsOnline()) {
      return "failed";
    }
    const reasons = await getMissingSourceReasons({
      workspaceId,
      datasetIds: missingDatasets,
      mapIds: missingMaps,
    });
    const allDeleted = [...missingDatasets, ...missingMaps].every((id) => {
      return reasons.get(id) === "deleted";
    });
    return allDeleted ? "deleted" : "restricted";
  }
  return undefined;
}

/** Checks whether a gadget can read each of its configured sources. */
export async function getGadgetUnavailableReason({
  workspaceId,
  getDatasets,
  sources,
}: {
  workspaceId: Workspace.Id;
  getDatasets: () => ReturnType<typeof DatasetClient.getAll>;
  sources: OpenedGadgetDescriptor["sources"];
}): Promise<"deleted" | "restricted" | "failed" | undefined> {
  const { datasetIds, mapIds } = sources;
  const datasets = datasetIds.length ? await getDatasets() : [];
  const readable = new Set(
    datasets.map((dataset) => {
      return dataset.id as string;
    }),
  );
  const missingDatasets = datasetIds.filter((id) => {
    return !readable.has(id);
  });
  const maps = await Promise.all(
    mapIds.map(async (id) => {
      return getIsOnline()
        ? AvaMapClient.getById({ id: id as AvaMap.Id })
        : AvaQueryClient.getQueryData<
            Awaited<ReturnType<typeof AvaMapClient.getById>>
          >(AvaMapClient.QueryKeys.getById({ id: id as AvaMap.Id }));
    }),
  );
  if (!getIsOnline() && (await _hasUnavailableMapData({ maps, getDatasets }))) {
    return "failed";
  }
  const missingMaps = mapIds.filter((_, index) => {
    return !maps[index] || maps[index]?.workspaceId !== workspaceId;
  });
  return await _getMissingSourceReason({
    workspaceId,
    missingDatasets,
    missingMaps,
  });
}
