import { z } from "zod";
import {
  DashboardMaps,
  MAX_DASHBOARD_MAP_DATASETS,
} from "$/agent/dashboardMaps/DashboardMaps/DashboardMaps";
import { AvaSupabase } from "$/db/supabase/AvaSupabase";
import { isDesktop } from "$/platform/isDesktop";

const UUID_SCHEMA = z.uuid();
const DATASET_GRANT_CHUNK_SIZE = 100;
const ACCESS_DENIED_CODES = new Set([
  "42501",
  "PGRST301",
  "PGRST302",
  "22P02",
]);
const ACCESS_DENIED_STATUSES = new Set([401, 403, 404]);
const ACCESS_DENIED_PATTERN =
  /permission denied|row-level security|not authorized|forbidden/i;

/** Outcome of verifying a saved map's chat eligibility under caller RLS. */
export type ReadChatMapResult =
  | { kind: "ready"; map: { id: string; name: string } }
  | { kind: "unavailable" }
  | { kind: "network_error" };

function _isAccessDeniedError(error: unknown): boolean {
  if (typeof error !== "object" || error === null) {
    return false;
  }
  const candidate = error as {
    code?: unknown;
    status?: unknown;
    message?: unknown;
  };
  if (
    typeof candidate.code === "string" &&
    ACCESS_DENIED_CODES.has(candidate.code)
  ) {
    return true;
  }
  if (
    typeof candidate.status === "number" &&
    ACCESS_DENIED_STATUSES.has(candidate.status)
  ) {
    return true;
  }
  return (
    typeof candidate.message === "string" &&
    ACCESS_DENIED_PATTERN.test(candidate.message)
  );
}

function _chunkDatasetIds(
  datasetIds: readonly string[],
): Array<readonly string[]> {
  const chunkCount = Math.ceil(datasetIds.length / DATASET_GRANT_CHUNK_SIZE);
  return Array.from({ length: chunkCount }, (_, index) => {
    const start = index * DATASET_GRANT_CHUNK_SIZE;
    return datasetIds.slice(start, start + DATASET_GRANT_CHUNK_SIZE);
  });
}

async function _readReadableDatasetIds(
  options: Readonly<{ workspaceId: string; datasetIds: readonly string[] }>,
): Promise<ReadonlySet<string>> {
  const chunks = _chunkDatasetIds(options.datasetIds);
  const responses = await Promise.all(
    chunks.map(async (chunk) => {
      const { data } = await AvaSupabase.db()
        .from("datasets")
        .select("id")
        .eq("workspace_id", options.workspaceId)
        .in("id", [...chunk])
        .throwOnError();
      return data ?? [];
    }),
  );
  return new Set(
    responses.flatMap((rows) => {
      return rows.flatMap((row) => {
        return typeof row.id === "string" ? [row.id] : [];
      });
    }),
  );
}

async function _readMapRecord(
  options: Readonly<{ workspaceId: string; mapId: string }>,
): Promise<{ id: string; name: string; layers: unknown } | undefined> {
  const { data } = await AvaSupabase.db()
    .from("maps")
    .select("id, name, layers:config->layers")
    .eq("workspace_id", options.workspaceId)
    .eq("id", options.mapId)
    .maybeSingle()
    .throwOnError();
  if (!data || typeof data.id !== "string" || typeof data.name !== "string") {
    return undefined;
  }
  return { id: data.id, name: data.name, layers: data.layers };
}

/**
 * Verifies one saved map's id, name, and workspace-scoped dataset grants
 * (including boundary datasets) under caller RLS, matching discovery
 * eligibility. Fails closed on missing records, revoked dataset grants, zero
 * dataset associations, desktop webview, or query errors while distinguishing
 * confirmed access denial from transient transport failures.
 */
export async function readChatMap(
  options: Readonly<{ workspaceId: string; mapId: string }>,
): Promise<ReadChatMapResult> {
  if (
    isDesktop() ||
    !options.workspaceId ||
    !UUID_SCHEMA.safeParse(options.mapId).success
  ) {
    return { kind: "unavailable" };
  }
  try {
    const mapRecord = await _readMapRecord(options);
    if (!mapRecord) {
      return { kind: "unavailable" };
    }
    const datasetIds = DashboardMaps.getDatasetIdsFromLayers(mapRecord.layers);
    if (
      datasetIds.length === 0 ||
      datasetIds.length > MAX_DASHBOARD_MAP_DATASETS
    ) {
      return { kind: "unavailable" };
    }
    const readableDatasetIds = await _readReadableDatasetIds({
      workspaceId: options.workspaceId,
      datasetIds,
    });
    if (
      !DashboardMaps.isEligibleForReadableDatasets({
        datasetIds,
        readableDatasetIds,
      })
    ) {
      return { kind: "unavailable" };
    }
    return {
      kind: "ready",
      map: { id: mapRecord.id, name: mapRecord.name },
    };
  } catch (error) {
    return _isAccessDeniedError(error)
      ? { kind: "unavailable" }
      : { kind: "network_error" };
  }
}
