import { readChatMap } from "@/clients/maps/readChatMap/readChatMap";
import { inspectDocumentForMapCard } from "@/views/DashboardApp/AvaPage/pblocks/buildPendingDashboardBlock/inspectDocumentForMapCardHelpers";
import type {
  SaveDashboardEditOptions,
  SaveDashboardEditResult,
} from "@/clients/dashboards/AgentDashboards/AgentDashboards.types";
import type { AvaPageData } from "@/views/DashboardApp/AvaPage/AvaPage.types";
import type { DashboardEdit } from "@/views/DashboardApp/AvaPage/utils/applyDashboardEdit/applyDashboardEdit";

/**
 * Returns why a save must not write: the turn that asked for it is over, or
 * the dashboard is open in the editor. Undefined when it can go on.
 */
export function checkPreWriteState(
  options: SaveDashboardEditOptions,
): SaveDashboardEditResult | undefined {
  if (!options.isCurrent()) {
    return { kind: "stale" };
  }
  return options.isEditing() ? { kind: "editor" } : undefined;
}

/** The saved map an edit inserts, or undefined for every other edit. */
export function getInsertedMap(
  edit: DashboardEdit,
): { blockId: string; mapId: string } | undefined {
  if (edit.kind !== "insert" || edit.item.type !== "Map") {
    return undefined;
  }
  const { id, mapId } = edit.item.props;
  return mapId === undefined
    ? undefined
    : { blockId: id, mapId: String(mapId) };
}

/**
 * Returns why a save must stop, or undefined when it can go on, after
 * checking that the user can still read the inserted map. The turn and the
 * editor are checked again because the map read takes time.
 */
export async function verifyMapAccess(options: {
  save: SaveDashboardEditOptions;
  mapId: string;
}): Promise<SaveDashboardEditResult | undefined> {
  const { save, mapId } = options;
  const mapResult = await readChatMap({
    workspaceId: save.workspaceId,
    mapId,
  });
  const blocked = checkPreWriteState(save);
  if (blocked) {
    return blocked;
  }
  if (mapResult.kind === "network_error") {
    return { kind: "failed" };
  }
  return mapResult.kind === "ready" ? undefined : { kind: "map_unavailable" };
}

/**
 * Returns how a Map insert ends when its block id is already in the stored
 * dashboard: `unavailable` when another block holds the id, `unchanged` when
 * an earlier try saved this map. Undefined when the insert can go on.
 */
export async function checkForSavedMap(options: {
  save: SaveDashboardEditOptions;
  data: AvaPageData;
  insertedMap: { blockId: string; mapId: string };
}): Promise<SaveDashboardEditResult | undefined> {
  const { save, data, insertedMap } = options;
  const match = inspectDocumentForMapCard({
    document: data,
    blockId: insertedMap.blockId,
    mapId: insertedMap.mapId,
  });
  if (match === "collision") {
    return { kind: "unavailable" };
  }
  return match === "already_saved"
    ? ((await verifyMapAccess({ save, mapId: insertedMap.mapId })) ?? {
        kind: "unchanged",
      })
    : undefined;
}
