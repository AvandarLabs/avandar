import { where } from "@avandar/utils";
import { GadgetDescriptors } from "$/models/DataPage/gadgets/GadgetDescriptors/GadgetDescriptors";
import { StructuredQuery } from "$/models/queries/StructuredQuery/StructuredQuery";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { DatasetColumnClient } from "@/clients/datasets/DatasetColumnClient";
import { AvaMapClient } from "@/clients/maps/AvaMapClient/AvaMapClient";
import { runStructuredQueryWithMetadata } from "@/clients/queries/runStructuredQueryWithMetadata/runStructuredQueryWithMetadata";
import { getMissingSourceReasons } from "@/clients/workspaces/getMissingSourceReasons/getMissingSourceReasons";
import { Logger } from "@/utils/Logger";
import type { AvaMap } from "$/models/AvaMap/AvaMap";
import type { ChartGadgetSettings } from "$/models/DataPage/gadgets/ChartGadgetDescriptor/ChartGadgetDescriptor";
import type { OpenedGadgetDescriptor } from "$/models/DataPage/gadgets/defineGadgetDescriptor/defineGadgetDescriptor";
import type { NumberGadgetSettings } from "$/models/DataPage/gadgets/NumberGadgetDescriptor/NumberGadgetDescriptor";
import type { Workspace } from "$/models/Workspace/Workspace";
import type {
  GadgetDataSource,
  GadgetLoad,
} from "../../GadgetDataSource.types";

type WorkspaceFilter = Parameters<typeof DatasetClient.getAll>[0];

async function _getUnavailableReason({
  workspaceId,
  inWorkspace,
  sources,
}: {
  workspaceId: Workspace.Id;
  inWorkspace: WorkspaceFilter;
  sources: OpenedGadgetDescriptor["sources"];
}): Promise<"deleted" | "restricted" | undefined> {
  const { datasetIds, mapIds } = sources;
  const datasets = datasetIds.length
    ? await DatasetClient.getAll(inWorkspace)
    : [];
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
      return AvaMapClient.getById({ id: id as AvaMap.Id });
    }),
  );
  const missingMaps = mapIds.filter((_, index) => {
    return !maps[index] || maps[index]?.workspaceId !== workspaceId;
  });
  if (missingDatasets.length || missingMaps.length) {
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

async function _loadGadget({
  workspaceId,
  inWorkspace,
  block,
}: {
  workspaceId: Workspace.Id;
  inWorkspace: WorkspaceFilter;
  block: Parameters<GadgetDataSource["load"]>[0];
}): Promise<GadgetLoad> {
  // Filters are currently ignored by the live source.
  try {
    const descriptor = GadgetDescriptors.openBlock(block);
    if (!descriptor || !descriptor.isReady) {
      return { status: "unavailable", reason: "failed" };
    }
    const reason = await _getUnavailableReason({
      workspaceId,
      inWorkspace,
      sources: descriptor.sources,
    });
    if (reason) {
      return { status: "unavailable", reason };
    }
    if (block.kind === "map") {
      return { status: "ready", result: { type: "map" } };
    }
    if (block.kind !== "chart" && block.kind !== "number") {
      return { status: "unavailable", reason: "failed" };
    }
    const settings = block.settings as
      | ChartGadgetSettings
      | NumberGadgetSettings;
    const { result } = await runStructuredQueryWithMetadata({
      auth: "workspace",
      workspaceId,
      query: StructuredQuery.makeEmpty(),
      rawSql: settings.query.sql,
    });
    return result.data.length === 0
      ? { status: "empty" }
      : { status: "ready", result: { type: "rows", rows: result } };
  } catch (error) {
    Logger.error(error, { devMsg: "Loading gadget data failed" });
    return { status: "unavailable", reason: "failed" };
  }
}

async function _getLiveFields({
  sources,
  inWorkspace,
}: {
  sources: Parameters<GadgetDataSource["getFields"]>[0];
  inWorkspace: WorkspaceFilter;
}): ReturnType<GadgetDataSource["getFields"]> {
  const [datasets, columns] = await Promise.all([
    DatasetClient.getAll(inWorkspace),
    DatasetColumnClient.getAll(inWorkspace),
  ]);
  const readable = new Set(
    datasets.map((dataset) => {
      return dataset.id as string;
    }),
  );
  const fields: Record<string, string[]> = {};
  sources.datasetIds
    .filter((id) => {
      return readable.has(id);
    })
    .forEach((id) => {
      fields[id] = [];
    });
  columns.forEach((column) => {
    if (column.detectedDataType !== "LIST") {
      fields[column.datasetId]?.push(column.name);
    }
  });
  return { datasets: fields, caseTypes: {} };
}

/** Supplies live workspace data to page gadgets and their filter controls. */
export function createLiveGadgetDataSource({
  workspaceId,
}: Readonly<{ workspaceId: Workspace.Id }>): GadgetDataSource {
  const inWorkspace = where("workspace_id", "eq", workspaceId);
  return {
    key: `live:${workspaceId}`,
    load: async (block) => {
      return _loadGadget({ block, workspaceId, inWorkspace });
    },
    getFields: async (sources) => {
      return _getLiveFields({ sources, inWorkspace });
    },
    getFieldValues: async () => {
      return { values: [], hasMore: false };
    },
    getMapSource: (mapId) => {
      return {
        type: "live",
        mapId: mapId as AvaMap.Id,
        workspaceId,
      };
    },
  };
}
