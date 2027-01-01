import { getIsOnline } from "@avandar/browser-utils";
import { where } from "@avandar/utils";
import { applyFiltersToSql } from "$/models/DataPage/filters/applyFiltersToSql/applyFiltersToSql";
import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import { StructuredQuery } from "$/models/queries/StructuredQuery/StructuredQuery";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { DatasetColumnClient } from "@/clients/datasets/DatasetColumnClient";
import { cacheOfflineColumns, getOfflineWorkspaceColumns, withOfflineColumnAccount } from "@/clients/datasets/offlineColumnCatalog/offlineColumnCatalog";
import { getDatasetIdsFromMapConfig } from "@/clients/maps/getDatasetIdsFromMapConfig/getDatasetIdsFromMapConfig";
import { AvaMapClient } from "@/clients/maps/AvaMapClient/AvaMapClient";
import { runColumnDistinctValuesQuery } from "@/clients/queries/ColumnDistinctValues/runColumnDistinctValuesQuery/runColumnDistinctValuesQuery";
import { runStructuredQueryWithMetadata } from "@/clients/queries/runStructuredQueryWithMetadata/runStructuredQueryWithMetadata";
import { getMissingSourceReasons } from "@/clients/workspaces/getMissingSourceReasons/getMissingSourceReasons";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import { Logger } from "@/utils/Logger";
import type { AvaMap } from "$/models/AvaMap/AvaMap";
import type { OpenedGadgetDescriptor } from "$/models/DataPage/gadgets/defineGadgetDescriptor/defineGadgetDescriptor";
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
}): Promise<"deleted" | "restricted" | "failed" | undefined> {
  const { datasetIds, mapIds } = sources;
  const datasets = datasetIds.length
    ? await _getDatasets(inWorkspace)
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
      return getIsOnline()
        ? AvaMapClient.getById({ id: id as AvaMap.Id })
        : AvaQueryClient.getQueryData<Awaited<ReturnType<typeof AvaMapClient.getById>>>(AvaMapClient.QueryKeys.getById({ id: id as AvaMap.Id }));
    }),
  );
  if (!getIsOnline()) {
    const mapDatasetIds = maps.flatMap((map) => {
      return map?.config ? getDatasetIdsFromMapConfig(map.config) : [];
    });
    if (mapDatasetIds.length > 0) {
      const cachedDatasets = await _getDatasets(inWorkspace);
      const cachedIds = new Set(cachedDatasets.map((dataset) => dataset.id));
      if (mapDatasetIds.some((id) => !cachedIds.has(id))) { return "failed"; }
    }
  }
  const missingMaps = mapIds.filter((_, index) => {
    return !maps[index] || maps[index]?.workspaceId !== workspaceId;
  });
  if (missingDatasets.length || missingMaps.length) {
    if (!getIsOnline()) { return "failed"; }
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

/**
 * Narrows a gadget's SQL to the rows its filters keep. Undefined, and logged,
 * when a filter cannot be followed, which the gadget's scope should have ruled
 * out.
 */
async function _getFilteredSql({
  sql,
  filters,
  sources,
  inWorkspace,
  workspaceId,
}: {
  workspaceId: Workspace.Id;
  sql: string;
  filters: Parameters<GadgetDataSource["load"]>[1];
  sources: OpenedGadgetDescriptor["sources"];
  inWorkspace: WorkspaceFilter;
}): Promise<string | undefined> {
  if (filters.length === 0) {
    return sql;
  }
  const filtered = applyFiltersToSql({
    sql,
    filters,
    fields: await _getLiveFields({ sources, inWorkspace, workspaceId }),
    // The gadget's scope only lets a filter through when the result has its
    // column.
    resultColumns: filters.flatMap(({ target }) => {
      return "columnName" in target ? [target.columnName] : [];
    }),
  });
  if (filtered.status === "cannot") {
    Logger.error(new Error("A gadget cannot follow its filters"), {
      filterIds: filtered.filterIds,
    });
    return undefined;
  }
  return filtered.sql;
}

/** The rows of a gadget's SQL, narrowed to those its filters keep. */
async function _loadRows({
  workspaceId,
  ...filterOptions
}: Parameters<typeof _getFilteredSql>[0] & {
  workspaceId: Workspace.Id;
}): Promise<GadgetLoad> {
  const rawSql = await _getFilteredSql({ ...filterOptions, workspaceId });
  if (rawSql === undefined) {
    return { status: "unavailable", reason: "failed" };
  }
  const { result } = await runStructuredQueryWithMetadata({
    auth: "workspace",
    workspaceId,
    query: StructuredQuery.makeEmpty(),
    rawSql,
  });
  return result.data.length === 0
    ? { status: "empty" }
    : { status: "ready", result: { type: "rows", rows: result } };
}

async function _loadGadget({
  workspaceId,
  inWorkspace,
  request,
  filters,
}: {
  workspaceId: Workspace.Id;
  inWorkspace: WorkspaceFilter;
  request: Parameters<GadgetDataSource["load"]>[0];
  filters: Parameters<GadgetDataSource["load"]>[1];
}): Promise<GadgetLoad> {
  try {
    if (!request.isReady) {
      return { status: "unavailable", reason: "failed" };
    }
    const reason = await _getUnavailableReason({
      workspaceId,
      inWorkspace,
      sources: request.sources,
    });
    if (reason) {
      return { status: "unavailable", reason };
    }
    const loadRequest = request.loadRequest;
    if (loadRequest.type === "map") {
      return { status: "ready", result: { type: "map" } };
    }
    if (loadRequest.type !== "rows") {
      return { status: "unavailable", reason: "failed" };
    }
    return await _loadRows({
      workspaceId,
      sql: loadRequest.sql,
      filters,
      sources: request.sources,
      inWorkspace,
    });
  } catch (error) {
    Logger.error(error, { devMsg: "Loading gadget data failed" });
    return { status: "unavailable", reason: "failed" };
  }
}

function _getCached<T>(key: readonly unknown[]): T {
  const value = AvaQueryClient.getQueryData<T>(key);
  if (value === undefined) {
    throw new Error("The requested data is not available on this computer");
  }
  return value;
}

function _getDatasets(inWorkspace: WorkspaceFilter) {
  return getIsOnline()
    ? DatasetClient.getAll(inWorkspace)
    : Promise.resolve(_getCached<Awaited<ReturnType<typeof DatasetClient.getAll>>>(DatasetClient.QueryKeys.getAll(inWorkspace)));
}

async function _getFieldCatalog(inWorkspace: WorkspaceFilter, workspaceId: Workspace.Id) {
  if (!getIsOnline()) {
    return getOfflineWorkspaceColumns(workspaceId);
  }
  return cacheOfflineColumns(workspaceId, async () => {
    const [rows, columns] = await Promise.all([_getDatasets(inWorkspace), DatasetColumnClient.getAll(inWorkspace)]);
    return { datasets: rows, columns };
  });
}

async function _getLiveFields({
  sources,
  inWorkspace,
  workspaceId,
}: {
  sources: Parameters<GadgetDataSource["getFields"]>[0];
  inWorkspace: WorkspaceFilter;
  workspaceId: Workspace.Id;
}): ReturnType<GadgetDataSource["getFields"]> {
  const { datasets, columns } = await _getFieldCatalog(inWorkspace, workspaceId);
  const readable = new Set(
    datasets.map((dataset) => {
      return dataset.id as string;
    }),
  );
  if (!getIsOnline() && sources.datasetIds.some((id) => !readable.has(id))) {
    throw new Error("A requested dataset is not available on this computer");
  }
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

/** The distinct values of each target that names a readable column. */
async function _getValueLists({
  targets,
  search,
  limit,
  inWorkspace,
  workspaceId,
}: Parameters<typeof _getLiveFieldValues>[0]) {
  const { datasets, columns } = await _getFieldCatalog(inWorkspace, workspaceId);
  if (!getIsOnline()) {
    targets.forEach((target) => {
      if (!("datasetId" in target)) { return; }
      const dataset = datasets.find(({ id }) => id === target.datasetId);
      const column = columns.find(({ datasetId, name }) => {
        return datasetId === target.datasetId && name === target.columnName;
      });
      if (!dataset || !column) {
        throw new Error("A requested field is not available on this computer");
      }
    });
  }
  return Promise.all(
    targets.flatMap((target) => {
      if (!("datasetId" in target)) {
        return [];
      }
      const dataset = datasets.find(({ id }) => {
        return id === target.datasetId;
      });
      const column = columns.find(({ datasetId, name }) => {
        return datasetId === target.datasetId && name === target.columnName;
      });
      return dataset && column
        ? [
            runColumnDistinctValuesQuery({
              dataSource: dataset,
              column: QueryColumn.makeFromDatasetColumn(column),
              search,
              limit,
            }),
          ]
        : [];
    }),
  );
}

/** The values of every readable target, each one once, most common first. */
async function _getLiveFieldValues(
  options: Parameters<GadgetDataSource["getFieldValues"]>[0] & {
    inWorkspace: WorkspaceFilter;
    workspaceId: Workspace.Id;
  },
): ReturnType<GadgetDataSource["getFieldValues"]> {
  const { limit } = options;
  const lists = await _getValueLists(options);
  const counts = new Map<string, number>();
  lists.forEach((list) => {
    list.values.forEach(({ value, count }) => {
      counts.set(value, (counts.get(value) ?? 0) + count);
    });
  });
  counts.delete("");
  // Ordered as one target's own list is: by count, and then by name.
  const values = [...counts]
    .toSorted(([name, count], [otherName, otherCount]) => {
      return otherCount - count || (name < otherName ? -1 : 1);
    })
    .map(([name]) => {
      return name;
    });
  return {
    values: values.slice(0, limit),
    hasMore:
      values.length > limit ||
      lists.some((list) => {
        return list.hasMore;
      }),
  };
}

/** Supplies live workspace data to page gadgets and their filter controls. */
export function createLiveGadgetDataSource({
  workspaceId,
}: Readonly<{ workspaceId: Workspace.Id }>): GadgetDataSource {
  const inWorkspace = where("workspace_id", "eq", workspaceId);
  return {
    key: `live:${workspaceId}`,
    load: async (request, filters) => {
      return _loadGadget({ request, filters, workspaceId, inWorkspace });
    },
    getFields: async (sources) => {
      return _getLiveFields({ sources, inWorkspace, workspaceId });
    },
    getFieldValues: async (options) => {
      return withOfflineColumnAccount(() => _getLiveFieldValues({ ...options, inWorkspace, workspaceId }));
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
