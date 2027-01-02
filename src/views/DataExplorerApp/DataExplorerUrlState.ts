import {
  isNonNullish,
  isPlainObject,
  makeObjectFromEntries,
  prop,
  propEq,
} from "@avandar/utils";
import { z } from "zod";
import { QueryAggregationType } from "$/models/queries/QueryAggregationType/QueryAggregationType";
import { UiPluginVizConfigSchema } from "$/models/vizs/AvaPluginVizConfig/PluginVizConfigSchemas/PluginVizConfigSchemas";
import { AvaVizConfigs } from "$/models/vizs/AvaVizConfig/AvaVizConfigs/AvaVizConfigs";
import type { DatasetSource } from "$/models/datasets/DatasetSource/DatasetSource";
import type { OrderByDirection } from "$/models/queries/StructuredQuery/StructuredQuery.types";
import type { UiVizConfig } from "$/models/vizs/UiVizConfig/UiVizConfig.types";
import type {
  DataExplorerAppState,
  OpenDatasetInfo,
} from "@/views/DataExplorerApp/DataExplorerStateManager/DataExplorerAppState.types";

/**
 * Validates the Data Explorer route's URL search params, which
 * `serializeStateToUrl` writes and `parseUrlSearch` reads so a reload or a
 * shared link reopens the same query and chart.
 *
 * We persist a minimal set of identifiers rather than serialising full
 * model objects, keeping URLs short and human-readable:
 *
 *   ?ds=<dataSourceId>
 *   &cols=<colName1>,<colName2>
 *   &agg=<colName>:<aggregationType>,...
 *   &orderBy=<colName>&orderDir=asc|desc
 *   &sql=<rawSql>
 *   &vc=<JSON-stringified UiVizConfig> (omitted when viz is the default table)
 *
 * `vc` references columns by `QueryResult` column name, never by column ID.
 * A URL has no column binding registry, so the IDs of one session mean
 * nothing to the tab that reopens the URL, which assigns fresh IDs to the same
 * columns.
 *
 * When `sql` is present it is the authoritative query: `ds`, `cols`, `agg`,
 * and `orderBy`/`orderDir` are not written (and are ignored on hydrate) so a
 * leftover Manual Query cannot conflict with AI / edited SQL.
 *
 * `sql` is omitted while the current query has a runtime error so refresh
 * does not re-apply broken SQL from the URL.
 */
export const DataExplorerSearchSchema = z.object({
  ds: z.string().optional(),
  cols: z.string().optional(),
  agg: z.string().optional(),
  orderBy: z.string().optional(),
  orderDir: z.enum(["asc", "desc"] as const).optional(),
  sql: z.string().optional(),
  vc: z.string().optional(),

  /** Compact JSON of `{ did, name, st, vid, vt }` for the open dataset. */
  od: z.string().optional(),
});

/** Public type for data explorer URL search. */
export type DataExplorerUrlSearch = z.infer<typeof DataExplorerSearchSchema>;

/** Public type for parsed URL state. */
export type ParsedUrlState = {
  dsId?: string;
  colNames?: readonly string[];
  aggregations?: Readonly<Record<string, QueryAggregationType.T>>;
  orderByColName?: string;
  orderDir?: OrderByDirection;
  rawSql?: string;
  vizConfig?: UiVizConfig;
  openDataset?: OpenDatasetInfo;
};

/** The value a JSON string holds, or undefined when the string is not JSON. */
function _parseJson(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}

/**
 * The chart config a `vc` param holds, or undefined when it is not JSON. A
 * plugin chart config must also pass `UiPluginVizConfigSchema`, since nothing
 * downstream can repair one that names no plugin chart type, so a failing one
 * is dropped and the Explorer opens on the table view.
 */
function _getUiVizConfigFromParam(vc: string): UiVizConfig | undefined {
  const parsed = _parseJson(vc);
  if (isPlainObject(parsed) && parsed["vizType"] === "plugin") {
    const pluginVizConfig = UiPluginVizConfigSchema.safeParse(parsed);
    return pluginVizConfig.success ? pluginVizConfig.data : undefined;
  }
  return parsed as UiVizConfig | undefined;
}

function _parseAggregationsParam(
  aggParam: string,
): Readonly<Record<string, QueryAggregationType.T>> | undefined {
  const aggEntries = aggParam
    .split(",")
    .map((pair): readonly [string, QueryAggregationType.T] | undefined => {
      const idx = pair.indexOf(":");
      if (idx === -1) {
        return undefined;
      }
      const name = pair.slice(0, idx);
      const type = pair.slice(idx + 1);
      if (name && QueryAggregationType.isValid(type)) {
        return [name, type] as const;
      }
      return undefined;
    })
    .filter(isNonNullish);
  return aggEntries.length > 0 ? makeObjectFromEntries(aggEntries) : undefined;
}

/** The open dataset as the `od` param holds it. */
type OpenDatasetParam = Record<"did" | "name", string> &
  Partial<Record<"st" | "vid" | "vt", string>>;

function _parseOpenDatasetParam({
  od = "",
  sql = "",
}: DataExplorerUrlSearch): OpenDatasetInfo | undefined {
  try {
    const raw = JSON.parse(od) as OpenDatasetParam;
    if (!raw.did || !raw.name) {
      return undefined;
    }
    // Older URLs were emitted before non-virtual datasets could be
    // opened; fall back to "virtual" so legacy links keep loading.
    const sourceType = (raw.st ?? "virtual") as DatasetSource.SourceType;
    return {
      datasetId: raw.did as OpenDatasetInfo["datasetId"],
      name: raw.name,
      sourceType,
      virtualDatasetId: raw.vid
        ? (raw.vid as NonNullable<OpenDatasetInfo["virtualDatasetId"]>)
        : undefined,
      restoredFromUrl: { seenUpdatedAt: raw.vt, rawSql: sql },
    };
  } catch {
    // Ignore malformed JSON.
    return undefined;
  }
}

/**
 * Parses the raw URL search params into typed, structured state that the
 * Data Explorer can use to restore its session.
 */
export function parseUrlSearch(search: DataExplorerUrlSearch): ParsedUrlState {
  const result: ParsedUrlState = {};

  if (search.ds) {
    result.dsId = search.ds;
  }
  if (search.cols) {
    result.colNames = search.cols.split(",").filter(Boolean);
  }
  if (search.agg) {
    const aggregations = _parseAggregationsParam(search.agg);
    if (aggregations) {
      result.aggregations = aggregations;
    }
  }
  if (search.orderBy) {
    result.orderByColName = search.orderBy;
  }
  if (search.orderDir) {
    result.orderDir = search.orderDir;
  }
  if (search.sql) {
    result.rawSql = search.sql;
  }
  if (search.vc) {
    const vizConfig = _getUiVizConfigFromParam(search.vc);
    if (vizConfig) {
      result.vizConfig = vizConfig;
    }
  }
  if (search.od) {
    const openDataset = _parseOpenDatasetParam(search);
    if (openDataset) {
      result.openDataset = openDataset;
    }
  }

  return result;
}

function _serializeOpenDatasetParam(openDataset: OpenDatasetInfo): string {
  const { datasetId, name, sourceType, virtualDatasetId } = openDataset;
  const { seenVirtualDataset, restoredFromUrl } = openDataset;
  return JSON.stringify({
    did: datasetId,
    name,
    st: sourceType,
    ...(virtualDatasetId ? { vid: virtualDatasetId } : {}),
    // When the seen query was stored, for a save after a reload.
    vt: seenVirtualDataset?.updatedAt ?? restoredFromUrl?.seenUpdatedAt,
  });
}

function _serializeStructuredQueryParams(
  query: DataExplorerAppState["query"],
): DataExplorerUrlSearch {
  const params: DataExplorerUrlSearch = {};
  if (query.dataSource) {
    params.ds = query.dataSource.id;
  }
  if (query.queryColumns.length > 0) {
    params.cols = query.queryColumns.map(prop("baseColumn.name")).join(",");
    const nonDefaultAggs = query.queryColumns.filter((col) => {
      const agg = query.aggregations[col.id];
      return agg !== undefined && agg !== "none";
    });
    if (nonDefaultAggs.length > 0) {
      params.agg = nonDefaultAggs
        .map((col) => {
          return `${col.baseColumn.name}:${query.aggregations[col.id]}`;
        })
        .join(",");
    }
  }
  if (query.orderByColumn) {
    const orderCol = query.queryColumns.find(propEq("id", query.orderByColumn));
    if (orderCol) {
      params.orderBy = orderCol.baseColumn.name;
      if (query.orderByDirection) {
        params.orderDir = query.orderByDirection;
      }
    }
  }
  return params;
}

/**
 * Returns the chart config keyed by `QueryResult` column names, for
 * `serializeStateToUrl` to write as `vc`. A config restored from the URL and
 * not yet bound to a result is returned unchanged.
 * Otherwise each column ID maps to its name in the latest result, and a slot
 * whose column is absent from that result is left out.
 */
function _getUiVizConfig(state: DataExplorerAppState): UiVizConfig {
  return (
    state.pendingUrlVizConfig ??
    AvaVizConfigs.toUiVizConfig({
      config: state.vizConfig,
      columns: state.lastResultColumns ?? [],
    }).config
  );
}

/**
 * Serialises the current Data Explorer state into the compact URL search
 * param format. Only non-default values are included.
 */
export function serializeStateToUrl(
  state: DataExplorerAppState,
): DataExplorerUrlSearch {
  const { query, rawSql, vizConfig } = state;
  // Raw SQL drives execution in `useDataQuery`; structured fields are ignored
  // when `rawSql` is set. Omit them from the URL so refresh never pairs a
  // stale `ds` from Manual Query with SQL that references other table names.
  const params: DataExplorerUrlSearch = rawSql
    ? {}
    : _serializeStructuredQueryParams(query);

  if (rawSql && !state.lastQueryError) {
    params.sql = rawSql;
  }

  // Omit `vc` when the viz is the same as the initial Data Explorer default
  // (`table` only). Otherwise Reset + URL sync would immediately put
  // `?vc={"vizType":"table"}` back after `navigate({ search: {} })`, and the
  // query string could never clear in one action.
  try {
    if (vizConfig.vizType !== "table") {
      params.vc = JSON.stringify(_getUiVizConfig(state));
    }
  } catch {
    // Ignore - viz config will fall back to defaults on next load.
  }

  if (state.openDataset) {
    params.od = _serializeOpenDatasetParam(state.openDataset);
  }

  return params;
}

/**
 * Clears every known explorer search key so TanStack Router drops stale
 * params.
 */
export const EMPTY_EXPLORER_URL_SEARCH: DataExplorerUrlSearch = {
  /** Ds exposed by `EMPTY_EXPLORER_URL_SEARCH`. */
  ds: undefined,
  /** Cols exposed by `EMPTY_EXPLORER_URL_SEARCH`. */
  cols: undefined,
  /** Agg exposed by `EMPTY_EXPLORER_URL_SEARCH`. */
  agg: undefined,
  /** Order by exposed by `EMPTY_EXPLORER_URL_SEARCH`. */
  orderBy: undefined,
  /** Order dir exposed by `EMPTY_EXPLORER_URL_SEARCH`. */
  orderDir: undefined,
  /** SQL exposed by `EMPTY_EXPLORER_URL_SEARCH`. */
  sql: undefined,
  /** Vc exposed by `EMPTY_EXPLORER_URL_SEARCH`. */
  vc: undefined,
  /** Od exposed by `EMPTY_EXPLORER_URL_SEARCH`. */
  od: undefined,
};

function _normalizeStructuredParams(
  parsed: ParsedUrlState,
): DataExplorerUrlSearch {
  const params: DataExplorerUrlSearch = {};
  if (parsed.dsId) {
    params.ds = parsed.dsId;
  }
  if (parsed.colNames && parsed.colNames.length > 0) {
    params.cols = parsed.colNames.join(",");
  }
  if (parsed.aggregations) {
    params.agg = Object.entries(parsed.aggregations)
      .map(([name, agg]) => {
        return `${name}:${agg}`;
      })
      .join(",");
  }
  if (parsed.orderByColName) {
    params.orderBy = parsed.orderByColName;
    if (parsed.orderDir) {
      params.orderDir = parsed.orderDir;
    }
  }
  return params;
}

/**
 * Normalises raw router search into the same compact shape as
 * `serializeStateToUrl`, so we can compare URL vs in-memory state without
 * fighting merge semantics (`navigate({ search: {} })` leaves stale keys).
 */
export function normalizeExplorerUrlSearch(
  search: DataExplorerUrlSearch,
): DataExplorerUrlSearch {
  const parsed = parseUrlSearch(search);
  const params: DataExplorerUrlSearch = parsed.rawSql
    ? { sql: parsed.rawSql }
    : _normalizeStructuredParams(parsed);

  if (parsed.vizConfig && parsed.vizConfig.vizType !== "table") {
    try {
      params.vc = JSON.stringify(parsed.vizConfig);
    } catch {
      // Ignore malformed viz JSON in the URL.
    }
  }

  if (parsed.openDataset) {
    params.od = _serializeOpenDatasetParam(parsed.openDataset);
  }

  return params;
}

/**
 * Are explorer URL search params equal available to data explorer app callers.
 */
export function areExplorerUrlSearchParamsEqual(
  left: DataExplorerUrlSearch,
  right: DataExplorerUrlSearch,
): boolean {
  return (
    JSON.stringify(normalizeExplorerUrlSearch(left)) ===
    JSON.stringify(normalizeExplorerUrlSearch(right))
  );
}

/**
 * Returns `true` when the Data Explorer state has not yet been modified from
 * its initial blank state (no data source, no columns, no raw SQL).
 */
export function isDefaultExplorerState(state: DataExplorerAppState): boolean {
  return (
    state.query.dataSource === undefined &&
    state.query.queryColumns.length === 0 &&
    state.rawSql === undefined
  );
}
