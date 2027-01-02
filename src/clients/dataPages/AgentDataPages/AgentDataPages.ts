import { AvaSupabase } from "$/db/supabase/AvaSupabase";
import { DataPageParsers } from "$/models/DataPage/DataPageParsers";
import { DataPageClient } from "@/clients/dataPages/DataPageClient/DataPageClient";
import { isNewFormatConfig } from "@/clients/dataPages/drafts/isNewFormatConfig/isNewFormatConfig";
import { countDataPageTiles } from "@/clients/dataPages/findDataPageTile/findDataPageTile";
import { updateDataPageRowIfUnchanged } from "@/clients/dataPages/updateDataPageRowIfUnchanged";
import { readChatMap } from "@/clients/maps/readChatMap/readChatMap";
import { UserClient } from "@/clients/UserClient";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import { buildPendingDataPageBlock } from "@/views/DataPagesApp/AvaPage/pblocks/buildPendingDataPageBlock/buildPendingDataPageBlock";
import { inspectDocumentForMapCard } from "@/views/DataPagesApp/AvaPage/pblocks/buildPendingDataPageBlock/inspectDocumentForMapCardHelpers";
import { makeMapBlockIdFromCardId } from "@/views/DataPagesApp/AvaPage/pblocks/buildPendingDataPageBlock/makeMapBlockIdFromCardId";
import { makePendingMapBlockFromMapId } from "@/views/DataPagesApp/AvaPage/pblocks/buildPendingDataPageBlock/makePendingMapBlockFromMapId";
import { DataPageColumnBindingPreparation } from "@/views/DataPagesApp/AvaPage/utils/DataPageColumnBindingPreparation/DataPageColumnBindingPreparation";
import { upgradeAvaPageData } from "@/views/DataPagesApp/AvaPage/utils/upgradeAvaPageData";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { ChatGeneratedDataPageBlock } from "$/types/chat.types";
import type { AgentDataPageCandidate } from "@/lib/agent/dataAgent/dataPages/resolveAgentDataPageTarget";
import type { AvaPageGenericData } from "@/views/DataPagesApp/AvaPage/AvaPage.types";

/** How saving a block to a data page ended. */
export type AppendDataPageBlockResult =
  | { kind: "saved" }
  /** Another save changed the row twice in a row. Retrying may work. */
  | { kind: "stale" }
  /** The data page is gone, or the user can no longer edit it. */
  | { kind: "unavailable" }
  /** The referenced map is no longer readable in this workspace. */
  | { kind: "map_unavailable" }
  /** The request failed, most often for want of a connection. */
  | { kind: "failed" };

async function loadWorkspaceDataPageCandidates(
  workspaceId: string,
): Promise<AgentDataPageCandidate[]> {
  const dataPages = await DataPageClient.getAll({
    where: { workspace_id: { eq: workspaceId } },
  });
  return dataPages
    .filter((dataPage) => {
      return !isNewFormatConfig(dataPage.config);
    })
    .map((dataPage) => {
      return {
        id: dataPage.id,
        name: dataPage.name,
        chartCount: countDataPageTiles(dataPage.config),
        updatedAt: dataPage.updatedAt,
      };
    });
}

function canEditDataPage(dataPageId: string): Promise<boolean> {
  return UserClient.canAccessResource({
    resourceType: "data_page",
    resourceId: dataPageId,
    minRole: "editor",
  });
}

async function canEditWorkspaceDataPage(
  options: Readonly<{ workspaceId: string; dataPageId: string }>,
): Promise<boolean> {
  const [isEditable, dataPages] = await Promise.all([
    canEditDataPage(options.dataPageId),
    DataPageClient.getAll({
      where: {
        workspace_id: { eq: options.workspaceId },
        id: { eq: options.dataPageId },
      },
    }),
  ]);
  return (
    isEditable &&
    dataPages.some((dataPage) => {
      return (
        dataPage.id === options.dataPageId &&
        dataPage.workspaceId === options.workspaceId
      );
    })
  );
}

type AppendBlockOptions = {
  workspaceId: Workspace.Id;
  dataPageId: string;
  block: ChatGeneratedDataPageBlock;
  cardId?: string;
  isCurrent?: () => boolean;
};

async function _verifyMapAccess(
  options: Readonly<AppendBlockOptions>,
): Promise<AppendDataPageBlockResult | undefined> {
  if (options.block.kind !== "Map") {
    return undefined;
  }
  const mapResult = await readChatMap({
    workspaceId: options.workspaceId,
    mapId: options.block.mapId,
  });
  if (options.isCurrent && !options.isCurrent()) {
    return { kind: "stale" };
  }
  if (mapResult.kind === "network_error") {
    return { kind: "failed" };
  }
  return mapResult.kind === "ready" ? undefined : { kind: "map_unavailable" };
}

async function _appendedConfig(
  options: Readonly<{
    data: ReturnType<typeof upgradeAvaPageData>;
    block: ChatGeneratedDataPageBlock;
    workspaceId: Workspace.Id;
    stableMapBlockId?: string;
  }>,
): Promise<DataPage.T["config"]> {
  const { data, block, workspaceId, stableMapBlockId } = options;
  const item =
    block.kind === "Map" && stableMapBlockId
      ? makePendingMapBlockFromMapId({
          mapId: block.mapId,
          blockId: stableMapBlockId,
        })
      : buildPendingDataPageBlock(block);
  const appended = {
    ...data,
    content: [...(data.content ?? []), item],
  };
  const prepared = await DataPageColumnBindingPreparation.prepareDocument({
    data: appended,
    auth: { auth: "workspace", workspaceId },
    queryClient: AvaQueryClient,
  });
  return prepared as DataPage.T["config"];
}

/**
 * Returns a collision or replay result for a Map append, or undefined when
 * the save can continue. Called by `_trySave` before it writes.
 */
async function _scanBeforePrepare(
  options: Readonly<{
    append: AppendBlockOptions;
    data: ReturnType<typeof upgradeAvaPageData>;
    stableMapBlockId: string | undefined;
  }>,
): Promise<AppendDataPageBlockResult | undefined> {
  const { append, data, stableMapBlockId } = options;
  if (append.block.kind !== "Map" || !stableMapBlockId) {
    return undefined;
  }
  const match = inspectDocumentForMapCard({
    document: data,
    blockId: stableMapBlockId,
    mapId: append.block.mapId,
  });
  if (match === "collision") {
    return { kind: "unavailable" };
  }
  if (match === "already_saved") {
    return (await _verifyMapAccess(append)) ?? { kind: "saved" };
  }
  return undefined;
}

/**
 * Saves one confirmed block, or returns undefined when the data page changed
 * under the write. Called by `AgentDataPages.appendBlock`.
 */
async function _trySave(
  options: Readonly<{
    append: AppendBlockOptions;
    stableMapBlockId: string | undefined;
  }>,
): Promise<AppendDataPageBlockResult | undefined> {
  const { append, stableMapBlockId } = options;
  const dataPage = await DataPageClient.getById({
    id: append.dataPageId as DataPage.Id,
  });
  if (!dataPage || dataPage.workspaceId !== append.workspaceId) {
    return { kind: "unavailable" };
  }
  const data = upgradeAvaPageData(dataPage.config as AvaPageGenericData);
  const scanOutcome = await _scanBeforePrepare({
    append,
    data,
    stableMapBlockId,
  });
  if (scanOutcome) {
    return scanOutcome;
  }
  const config = await _appendedConfig({
    data,
    block: append.block,
    workspaceId: append.workspaceId,
    stableMapBlockId,
  });
  if (append.isCurrent && !append.isCurrent()) {
    return { kind: "stale" };
  }
  const mapFailure = await _verifyMapAccess(append);
  if (mapFailure) {
    return mapFailure;
  }
  const updated = await updateDataPageRowIfUnchanged({
    dbClient: AvaSupabase.db(),
    dataPage,
    dbUpdate: DataPageParsers.fromModelUpdateToDBUpdate({ config }),
  });
  return updated ? { kind: "saved" } : undefined;
}

async function appendBlockToDataPage(
  options: Readonly<AppendBlockOptions>,
): Promise<AppendDataPageBlockResult> {
  try {
    if (options.isCurrent && !options.isCurrent()) {
      return { kind: "stale" };
    }
    let stableMapBlockId: string | undefined;
    if (options.block.kind === "Map" && options.cardId !== undefined) {
      stableMapBlockId = makeMapBlockIdFromCardId(options.cardId);
      if (!stableMapBlockId) {
        return { kind: "unavailable" };
      }
    }
    if (!(await canEditDataPage(options.dataPageId))) {
      return { kind: "unavailable" };
    }
    const saveParams = { append: options, stableMapBlockId };
    const result = (await _trySave(saveParams)) ?? (await _trySave(saveParams));
    if (result?.kind === "saved") {
      void AvaQueryClient.invalidateQueries({
        queryKey: DataPageClient.QueryKeys.getAll(),
      });
      void AvaQueryClient.invalidateQueries({
        queryKey: DataPageClient.QueryKeys.getById({
          id: options.dataPageId as DataPage.Id,
        }),
      });
    }
    return result ?? { kind: "stale" };
  } catch {
    return { kind: "failed" };
  }
}

/**
 * Data page client helpers for agent card saves: candidate loading, edit
 * checks, and idempotent block appends. Use it when a chat card or hosted
 * turn must confirm a data page target and save a block.
 */
export const AgentDataPages = {
  /**
   * Every data page in the workspace, as candidates for the agent's name
   * match: id, name, chart count, and last save. The workspace filter is
   * load-bearing: without it, the select policy also returns public
   * data pages of other workspaces.
   */
  loadWorkspaceDataPageCandidates,

  /** Whether the current user may edit the data page. */
  canEditDataPage,

  /**
   * Whether the data page belongs to `workspaceId` under caller RLS and the
   * caller holds editor access to it.
   */
  canEditWorkspaceDataPage,

  /**
   * Saves one block onto a data page and returns how that save ended.
   * Called by `confirmAgentDataPageCard`.
   */
  appendBlockToDataPage,
};
