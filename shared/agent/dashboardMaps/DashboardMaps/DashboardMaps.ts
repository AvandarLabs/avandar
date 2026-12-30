import { isDefined, prop, sortObjList, sortStrings } from "@avandar/utils";
import { z } from "zod";
import {
  makeDashboardMapPromptSectionFromContext,
  MAX_DASHBOARD_MAP_DATASETS,
  MAX_DASHBOARD_MAPS,
  MAX_DASHBOARD_MAP_LINKS,
  MAX_DASHBOARD_MAPS_JSON_CHARS,
  MAX_MAP_NAME_CHARS,
  sanitizeDashboardMapLabel,
} from "$/agent/dashboardMaps/DashboardMaps/dashboardMapsPromptHelpers.ts";
import type {
  DashboardMapContext,
  DashboardMapLink,
  DashboardMapRow,
  DashboardMapSummary,
  ProjectedDashboardMapRow,
} from "$/agent/dashboardMaps/DashboardMaps/DashboardMaps.types.ts";
import type { SqlTableAlias } from "$/models/chat/SqlTableAlias/SqlTableAlias.ts";

export {
  MAX_DASHBOARD_MAP_DATASETS,
  MAX_DASHBOARD_MAPS,
  MAX_DASHBOARD_MAP_LINKS,
  MAX_DASHBOARD_MAPS_JSON_CHARS,
  MAX_MAP_NAME_CHARS,
};
export type {
  DashboardMapContext,
  DashboardMapLink,
  DashboardMapPromptSection,
  DashboardMapRow,
  DashboardMapSummary,
  ProjectedDashboardMapRow,
} from "$/agent/dashboardMaps/DashboardMaps/DashboardMaps.types.ts";

const UUID_SCHEMA = z.uuid();
const FORBIDDEN_ENCODED_SLUG_PATTERN = /[/\\?#\s]/;
const FORBIDDEN_DECODED_SLUG_PATTERN = /[/\\?#]/;
const FORBIDDEN_HREF_PATTERN = /[\\#\s]/;
const CANONICAL_PATH_PATTERN = /^\/([^/]+)\/map$/;
const CANONICAL_QUERY_PATTERN = /^datasetId=([^&]+)$/;

function _hasControlChar(text: string): boolean {
  return Array.from(text).some((character) => {
    return character.charCodeAt(0) <= 0x1f;
  });
}

function _isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_SCHEMA.safeParse(value).success;
}

function _isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function _isValidWorkspaceSlug(slug: string | undefined): slug is string {
  if (!slug || slug.trim() === "") {
    return false;
  }
  if (slug === "." || slug === "..") {
    return false;
  }
  return !FORBIDDEN_DECODED_SLUG_PATTERN.test(slug) && !_hasControlChar(slug);
}

function _getSourceDatasetId(
  layer: Record<string, unknown>,
): string | undefined {
  if (!_isRecord(layer.source) || !_isRecord(layer.source.dataSource)) {
    return undefined;
  }
  const { dataSource } = layer.source;
  if (dataSource.__type !== "Dataset") {
    return undefined;
  }
  return _isUuid(dataSource.id) ? dataSource.id : undefined;
}

function _getBoundaryDatasetId(
  layer: Record<string, unknown>,
): string | undefined {
  if (!_isRecord(layer.geoBinding)) {
    return undefined;
  }
  const { type, boundary } = layer.geoBinding;
  if (type !== "joinToBoundaries" && type !== "aggregatePointsToBoundaries") {
    return undefined;
  }
  if (!_isRecord(boundary)) {
    return undefined;
  }
  return _isUuid(boundary.datasetId) ? boundary.datasetId : undefined;
}

function _extractDatasetIdsFromLayers(layers: unknown): string[] {
  if (!Array.isArray(layers)) {
    return [];
  }
  const ids = layers.flatMap((layer) => {
    if (!_isRecord(layer)) {
      return [];
    }
    return [_getSourceDatasetId(layer), _getBoundaryDatasetId(layer)].filter(
      isDefined,
    );
  });
  return sortStrings(Array.from(new Set(ids)));
}

function _buildHref(options: {
  workspaceSlug: string | undefined;
  datasetId: string;
}): string | undefined {
  if (!_isValidWorkspaceSlug(options.workspaceSlug)) {
    return undefined;
  }
  if (!_isUuid(options.datasetId)) {
    return undefined;
  }
  return `/${encodeURIComponent(options.workspaceSlug)}/map?datasetId=${encodeURIComponent(options.datasetId)}`;
}

function _isCanonicalHref(href: string): boolean {
  if (!href.startsWith("/") || href.startsWith("//")) {
    return false;
  }
  if (FORBIDDEN_HREF_PATTERN.test(href) || _hasControlChar(href)) {
    return false;
  }
  const parts = href.split("?");
  const path = parts[0];
  const query = parts[1];
  if (parts.length !== 2 || !path || !query) {
    return false;
  }
  const pathMatch = CANONICAL_PATH_PATTERN.exec(path);
  const queryMatch = CANONICAL_QUERY_PATTERN.exec(query);
  const encodedSlug = pathMatch?.[1];
  const rawDatasetId = queryMatch?.[1];
  if (!encodedSlug || !rawDatasetId) {
    return false;
  }
  const decoded = (() => {
    try {
      return {
        decodedSlug: decodeURIComponent(encodedSlug),
        decodedDatasetId: decodeURIComponent(rawDatasetId),
      };
    } catch {
      return undefined;
    }
  })();
  if (!decoded) {
    return false;
  }
  if (
    !_isValidWorkspaceSlug(decoded.decodedSlug) ||
    FORBIDDEN_ENCODED_SLUG_PATTERN.test(encodedSlug)
  ) {
    return false;
  }
  return (
    decoded.decodedDatasetId === rawDatasetId &&
    _isUuid(decoded.decodedDatasetId)
  );
}

function _isEligibleForReadableDatasets(options: {
  datasetIds: readonly string[];
  readableDatasetIds: ReadonlySet<string>;
}): boolean {
  if (options.datasetIds.length === 0) {
    return false;
  }
  // Match MapViewer eligibility: every referenced source and boundary
  // dataset must be readable by the caller, or the viewer cannot draw it.
  return options.datasetIds.every((datasetId) => {
    return options.readableDatasetIds.has(datasetId);
  });
}

function _projectRow(
  row: Readonly<DashboardMapRow>,
): ProjectedDashboardMapRow | undefined {
  if (!_isUuid(row.id)) {
    return undefined;
  }
  const datasetIds = _extractDatasetIdsFromLayers(row.layers);
  if (datasetIds.length === 0) {
    return undefined;
  }
  return {
    id: row.id,
    name: sanitizeDashboardMapLabel(row.name),
    datasetIds,
  };
}

function _buildLinks(options: {
  datasets: ReadonlyArray<{ id: string; name: string }>;
  workspaceSlug: string | undefined;
}): DashboardMapLink[] {
  const uniqueIds = sortStrings(
    Array.from(new Set(options.datasets.map(prop("id")).filter(_isUuid))),
  );
  if (uniqueIds.length > MAX_DASHBOARD_MAP_LINKS) {
    return [];
  }
  return uniqueIds.flatMap((datasetId) => {
    const href = _buildHref({
      workspaceSlug: options.workspaceSlug,
      datasetId,
    });
    return href ? [{ datasetId, href }] : [];
  });
}

function _buildMapsFromProjected(options: {
  rows: readonly ProjectedDashboardMapRow[];
  readableDatasetIds: ReadonlySet<string>;
}): { maps: DashboardMapSummary[]; overflowed: boolean } {
  const byId = new Map<string, DashboardMapSummary>();
  let overflowed = false;
  options.rows.forEach((row) => {
    if (overflowed || !_isUuid(row.id) || byId.has(row.id)) {
      return;
    }
    if (
      !_isEligibleForReadableDatasets({
        datasetIds: row.datasetIds,
        readableDatasetIds: options.readableDatasetIds,
      })
    ) {
      return;
    }
    if (
      row.datasetIds.length > MAX_DASHBOARD_MAP_DATASETS ||
      byId.size >= MAX_DASHBOARD_MAPS
    ) {
      overflowed = true;
      return;
    }
    byId.set(row.id, {
      id: row.id,
      name: sanitizeDashboardMapLabel(row.name),
      datasetIds: row.datasetIds,
    });
  });
  if (overflowed) {
    return { maps: [], overflowed: true };
  }
  const maps = sortObjList(Array.from(byId.values()), {
    sortBy: (map) => {
      return map.id;
    },
  });
  return { maps, overflowed: false };
}

function _fromProjectedRows(
  options: Readonly<{
    rows: readonly ProjectedDashboardMapRow[] | undefined;
    datasets: ReadonlyArray<{ id: string; name: string }>;
    workspaceSlug?: string;
    overflowed?: boolean;
  }>,
): DashboardMapContext {
  const links = _buildLinks({
    datasets: options.datasets,
    workspaceSlug: options.workspaceSlug,
  });
  if (options.rows === undefined || options.overflowed) {
    return { status: "unavailable", maps: [], links };
  }
  const readableDatasetIds = new Set(
    options.datasets.map(prop("id")).filter(_isUuid),
  );
  const { maps, overflowed: mapsOverflowed } = _buildMapsFromProjected({
    rows: options.rows,
    readableDatasetIds,
  });
  if (mapsOverflowed) {
    return { status: "unavailable", maps: [], links };
  }
  return {
    status: "available",
    maps,
    links,
  };
}

/**
 * Projects saved maps into a deterministic chat-safe catalog, validates
 * canonical Maps links, and formats map metadata as escaped JSON data for
 * prompts.
 *
 * Use it wherever chat needs a bounded saved-map catalog, such as a
 * dashboard mention or an offline map request.
 */
export const DashboardMaps = {
  /**
   * Extracts sorted, deduplicated dataset UUIDs referenced as layer sources or
   * boundary joins from raw map layers.
   */
  getDatasetIdsFromLayers: _extractDatasetIdsFromLayers,

  /**
   * True when a map references at least one dataset and every referenced
   * source or boundary dataset is readable by the caller.
   */
  isEligibleForReadableDatasets: _isEligibleForReadableDatasets,

  /**
   * Returns a compact `{ id, name, datasetIds }` projection, or undefined
   * when the row is not a usable saved map.
   */
  makeProjectedRowFromMapRow: _projectRow,

  /** Builds a deterministic, bounded catalog from already-projected rows. */
  makeContextFromProjectedRows: _fromProjectedRows,

  /**
   * Builds a deterministic, bounded catalog from raw projected map rows and
   * readable datasets.
   */
  makeContextFromRows: (
    options: Readonly<{
      rows: readonly DashboardMapRow[] | undefined;
      datasets: ReadonlyArray<{ id: string; name: string }>;
      workspaceSlug?: string;
    }>,
  ): DashboardMapContext => {
    return _fromProjectedRows({
      rows: options.rows?.map(_projectRow).filter(isDefined),
      datasets: options.datasets,
      workspaceSlug: options.workspaceSlug,
    });
  },

  /**
   * Builds a canonical root-relative Maps link for one workspace and dataset.
   */
  makeHrefFromWorkspaceAndDataset: _buildHref,

  /**
   * True only for canonical single-root Maps links with one UUID `datasetId`.
   */
  isHref: _isCanonicalHref,

  /**
   * Formats saved maps into a bounded `<dashboard_maps>` prompt section and
   * returns the matching effective status and server allowlist.
   */
  makePromptSectionFromContext: makeDashboardMapPromptSectionFromContext,

  /**
   * Serializes saved maps and dataset links into a labeled JSON data section
   * with aliases instead of raw dataset IDs and escaped markup delimiters.
   */
  makePromptTextFromContext: (
    options: Readonly<{
      context: Readonly<DashboardMapContext>;
      aliases: readonly SqlTableAlias.T[];
    }>,
  ): string => {
    return makeDashboardMapPromptSectionFromContext(options).text;
  },
};
