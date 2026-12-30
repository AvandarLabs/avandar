import { where } from "@avandar/utils";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { DatasetColumnClient } from "@/clients/datasets/DatasetColumnClient";
import { AvaMapClient } from "@/clients/maps/AvaMapClient/AvaMapClient";
import { runStructuredQueryWithMetadata } from "@/clients/queries/runStructuredQueryWithMetadata/runStructuredQueryWithMetadata";
import { getMissingSourceReasons } from "@/clients/workspaces/getMissingSourceReasons/getMissingSourceReasons";
import { Logger } from "@/utils/Logger";
import { GadgetDescriptors } from "$/models/DataPage/gadgets/GadgetDescriptors/GadgetDescriptors";
import { StructuredQuery } from "$/models/queries/StructuredQuery/StructuredQuery";
import type { AvaMap } from "$/models/AvaMap/AvaMap";
import type { ChartGadgetSettings } from "$/models/DataPage/gadgets/ChartGadgetDescriptor/ChartGadgetDescriptor";
import type { NumberGadgetSettings } from "$/models/DataPage/gadgets/NumberGadgetDescriptor/NumberGadgetDescriptor";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { GadgetDataSource } from "../../GadgetDataSource.types";

/** Supplies live workspace data to page gadgets and their filter controls. */
export function createLiveGadgetDataSource({ workspaceId }: Readonly<{ workspaceId: Workspace.Id }>): GadgetDataSource {
  const inWorkspace = where("workspace_id", "eq", workspaceId);
  return {
    key: `live:${workspaceId}`,
    load: async (block, _filters) => {
      // Filters are accepted here so the same source can support filter controls.
      try {
        const descriptor = GadgetDescriptors.openBlock(block);
        if (!descriptor || !descriptor.isReady) {
          return { status: "unavailable", reason: "failed" };
        }
        const { datasetIds, mapIds } = descriptor.sources;
        const datasets = datasetIds.length ? await DatasetClient.getAll(inWorkspace) : [];
        const readable = new Set(datasets.map((dataset) => dataset.id as string));
        const missingDatasets = datasetIds.filter((id) => !readable.has(id));
        const maps = await Promise.all(mapIds.map(async (id) => {
          return AvaMapClient.getById({ id: id as AvaMap.Id });
        }));
        const missingMaps = mapIds.filter((_, index) => !maps[index] || maps[index]?.workspaceId !== workspaceId);
        if (missingDatasets.length || missingMaps.length) {
          const reasons = await getMissingSourceReasons({ workspaceId, datasetIds: missingDatasets, mapIds: missingMaps });
          const allDeleted = [...missingDatasets, ...missingMaps].every((id) => reasons.get(id) === "deleted");
          return { status: "unavailable", reason: allDeleted ? "deleted" : "restricted" };
        }
        if (block.kind === "map") {
          return { status: "ready", result: { type: "map" } };
        }
        if (block.kind !== "chart" && block.kind !== "number") {
          return { status: "unavailable", reason: "failed" };
        }
        const settings = block.settings as ChartGadgetSettings | NumberGadgetSettings;
        const { result } = await runStructuredQueryWithMetadata({ auth: "workspace", workspaceId, query: StructuredQuery.makeEmpty(), rawSql: settings.query.sql });
        return result.data.length === 0 ? { status: "empty" } : { status: "ready", result: { type: "rows", rows: result } };
      } catch (error) {
        Logger.error(error, { devMsg: "Loading gadget data failed" });
        return { status: "unavailable", reason: "failed" };
      }
    },
    getFields: async (sources) => {
      const [datasets, columns] = await Promise.all([DatasetClient.getAll(inWorkspace), DatasetColumnClient.getAll(inWorkspace)]);
      const readable = new Set(datasets.map((dataset) => dataset.id as string));
      const fields: Record<string, string[]> = {};
      sources.datasetIds.filter((id) => readable.has(id)).forEach((id) => { fields[id] = []; });
      columns.forEach((column) => {
        if (fields[column.datasetId] && column.detectedDataType !== "LIST") {
          fields[column.datasetId].push(column.name);
        }
      });
      return { datasets: fields, caseTypes: {} };
    },
    getFieldValues: async () => ({ values: [], hasMore: false }),
    getMapSource: (mapId) => ({ type: "live", mapId: mapId as AvaMap.Id, workspaceId }),
  };
}
