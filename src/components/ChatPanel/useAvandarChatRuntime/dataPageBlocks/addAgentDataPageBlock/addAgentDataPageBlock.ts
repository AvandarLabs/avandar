import { AgentDataPages } from "@/clients/dataPages/AgentDataPages/AgentDataPages";
import { readChatMap } from "@/clients/maps/readChatMap/readChatMap";
import { AgentDataPageBlock } from "@/components/ChatPanel/ChatThread/AgentDataPageBlockPart/AgentDataPageBlock";
import { isLegacyAgentDataPage } from "@/components/ChatPanel/isLegacyAgentDataPage";
import { ChatAnalyticsPayloads } from "@/components/ChatPanel/useAvandarChatRuntime/ChatAnalyticsPayloads/ChatAnalyticsPayloads";
import { resolveAgentDataPageTarget } from "@/lib/agent/dataAgent/dataPages/resolveAgentDataPageTarget";
import { AnalyticsClient } from "@/lib/analytics/AnalyticsClient";
import { buildPendingDataPageBlock } from "@/views/DataPagesApp/AvaPage/pblocks/buildPendingDataPageBlock/buildPendingDataPageBlock";
import type { ChatGeneratedDataPageBlock } from "$/types/chat.types";
import type { AgentDataPageBlockData } from "@/components/ChatPanel/ChatThread/AgentDataPageBlockPart/AgentDataPageBlock";
import type {
  AgentTurnGadgetContext,
  DataAgentTurnOptions,
} from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentConversation.types";
import type {
  DataAgentDataPageBlockOutcome,
  DataAgentHost,
} from "@/lib/agent/dataAgent/DataAgentHost";
import type { AgentDataPageCandidate } from "@/lib/agent/dataAgent/dataPages/resolveAgentDataPageTarget";

type AddDataPageBlockRequest = Parameters<
  NonNullable<DataAgentHost["addDataPageBlock"]>
>[0];

/** Every data page the turn's mentions and tray name. */
function _contextDataPagesOf(
  gadgetContext: AgentTurnGadgetContext | undefined,
): AgentDataPageCandidate[] {
  return [...(gadgetContext?.contexts?.values() ?? [])].flatMap((context) => {
    return context.kind === "data_page"
      ? [{ id: context.ref.gadgetId, name: context.name }]
      : [];
  });
}

/**
 * The workspace's data pages each turn loaded, by the turn's options. A turn
 * is a fresh object, so nothing carries over to the next one.
 */
const workspaceDataPagesByTurn = new WeakMap<
  DataAgentTurnOptions,
  Promise<readonly AgentDataPageCandidate[]>
>();

/**
 * The workspace's data pages, loaded once per turn however many times the
 * agent names a data page. A failed load is not kept, so the next call
 * tries again.
 */
function _loadWorkspaceDataPagesOnce(
  turn: DataAgentTurnOptions,
): Promise<readonly AgentDataPageCandidate[]> {
  const existing = workspaceDataPagesByTurn.get(turn);
  if (existing) {
    return existing;
  }
  const loading = AgentDataPages.loadWorkspaceDataPageCandidates(
    turn.workspaceId,
  );
  workspaceDataPagesByTurn.set(turn, loading);
  loading.catch(() => {
    workspaceDataPagesByTurn.delete(turn);
  });
  return loading;
}

/**
 * Queues the block unsaved into the open editor and logs that it reached
 * the data page. The payload is built first, so its count reads the
 * editor's content before the block lands.
 */
function _queueIntoEditor(
  options: Readonly<{
    turn: DataAgentTurnOptions;
    editor: NonNullable<DataAgentTurnOptions["dataPageEditor"]>;
    block: ChatGeneratedDataPageBlock;
    dataPageId: string;
  }>,
): void {
  const { editor, block, dataPageId } = options;
  const payload = ChatAnalyticsPayloads.fromDataPageBlock({
    block,
    dataPageId,
    editorState: editor.getState(),
  });
  editor.dispatch.queuePendingBlock({
    pendingId: crypto.randomUUID(),
    block: buildPendingDataPageBlock(block),
    dataPageId,
  });
  void AnalyticsClient.logEvent({
    event: "data_page.block_added_via_chat",
    workspaceId: options.turn.workspaceId,
    app: "data_pages",
    payload,
  });
}

async function _canEditTarget(
  options: Readonly<{
    turn: DataAgentTurnOptions;
    dataPageId: string;
    isMap: boolean;
  }>,
): Promise<boolean> {
  return options.isMap
    ? AgentDataPages.canEditWorkspaceDataPage({
        workspaceId: options.turn.workspaceId,
        dataPageId: options.dataPageId,
      })
    : AgentDataPages.canEditDataPage(options.dataPageId);
}

function _throwIfRunStopped(
  options: Readonly<{ turn: DataAgentTurnOptions; signal?: AbortSignal }>,
): void {
  options.signal?.throwIfAborted();
  options.turn.abortSignal?.throwIfAborted();
}

type ApplyTargetOptions = {
  turn: DataAgentTurnOptions;
  signal?: AbortSignal;
  cards: AgentDataPageBlockData[];
  block: ChatGeneratedDataPageBlock;
  target:
    | { kind: "editor"; dataPageId: string }
    | { kind: "card"; candidates: readonly AgentDataPageCandidate[] };
};

function _applyTarget(
  options: Readonly<ApplyTargetOptions>,
): DataAgentDataPageBlockOutcome {
  const { turn, cards, block, target } = options;
  _throwIfRunStopped(options);
  if (target.kind === "editor" && turn.dataPageEditor) {
    _queueIntoEditor({
      turn,
      editor: turn.dataPageEditor,
      block,
      dataPageId: target.dataPageId,
    });
    return { kind: "added_to_editor" };
  }
  if (target.kind === "card") {
    cards.push(
      AgentDataPageBlock.create({ block, candidates: target.candidates }),
    );
    return { kind: "card_shown" };
  }
  return { kind: "no_current" };
}

function _findTarget(
  options: Readonly<{
    turn: DataAgentTurnOptions;
    requested: string;
    isMap: boolean;
  }>,
) {
  const { turn, requested, isMap } = options;
  const pageDataPage = turn.pageContext?.dataPage;
  const contextDataPages = _contextDataPagesOf(turn.gadgetContext);
  return resolveAgentDataPageTarget({
    requested,
    openEditorDataPageId: turn.dataPageEditor?.activeDataPageId,
    pageDataPage: pageDataPage
      ? { id: pageDataPage.id, name: pageDataPage.name }
      : undefined,
    contextDataPages,
    loadWorkspaceDataPages: () => {
      return _loadWorkspaceDataPagesOnce(turn);
    },
    canEdit: async (dataPageId) => {
      if (!(await _canEditTarget({ turn, dataPageId, isMap }))) {
        return false;
      }
      // The open editor and workspace candidates already use legacy blocks.
      // Page context and mentions reach the resolver before that list.
      const fromContext =
        pageDataPage?.id === dataPageId ||
        contextDataPages.some((page) => {
          return page.id === dataPageId;
        });
      if (
        !fromContext ||
        dataPageId === turn.dataPageEditor?.activeDataPageId
      ) {
        return true;
      }
      return isLegacyAgentDataPage({
        workspaceId: turn.workspaceId,
        dataPageId,
      });
    },
  });
}

type AddOpenCurrentMapOptions = {
  turn: DataAgentTurnOptions;
  cards: AgentDataPageBlockData[];
  block: Extract<ChatGeneratedDataPageBlock, { kind: "Map" }>;
  openEditorDataPageId: string;
  signal?: AbortSignal;
};

async function _addOpenCurrentMap(
  options: Readonly<AddOpenCurrentMapOptions>,
): Promise<DataAgentDataPageBlockOutcome> {
  const { turn, block, openEditorDataPageId } = options;
  const loaded = await (async () => {
    try {
      return await Promise.all([
        readChatMap({ workspaceId: turn.workspaceId, mapId: block.mapId }),
        AgentDataPages.canEditWorkspaceDataPage({
          workspaceId: turn.workspaceId,
          dataPageId: openEditorDataPageId,
        }),
      ]);
    } catch {
      return undefined;
    }
  })();
  if (!loaded) {
    return turn.isStale?.() ? { kind: "stale" } : { kind: "network_error" };
  }
  const [mapResult, canEdit] = loaded;
  if (turn.isStale?.()) {
    return { kind: "stale" };
  }
  const mapFailure = _mapFailureOutcome(mapResult);
  if (mapFailure) {
    return mapFailure;
  }
  const liveEditorId = turn.dataPageEditor?.getState().activeDataPageId;
  if (!canEdit || liveEditorId !== openEditorDataPageId) {
    return { kind: "no_current" };
  }
  return _applyTarget({
    ...options,
    target: { kind: "editor", dataPageId: openEditorDataPageId },
  });
}

function _mapFailureOutcome(
  mapResult: Awaited<ReturnType<typeof readChatMap>>,
): DataAgentDataPageBlockOutcome | undefined {
  if (mapResult.kind === "network_error") {
    return { kind: "network_error" };
  }
  return mapResult.kind === "ready" ? undefined : { kind: "map_unavailable" };
}

type AddNamedMapBlockOptions = {
  turn: DataAgentTurnOptions;
  cards: AgentDataPageBlockData[];
  dataPage: string;
  block: Extract<ChatGeneratedDataPageBlock, { kind: "Map" }>;
  signal?: AbortSignal;
};

async function _addNamedMapBlock(
  options: Readonly<AddNamedMapBlockOptions>,
): Promise<DataAgentDataPageBlockOutcome> {
  const { turn, dataPage, block } = options;
  const loaded = await (async () => {
    try {
      return await Promise.all([
        readChatMap({ workspaceId: turn.workspaceId, mapId: block.mapId }),
        _findTarget({ turn, requested: dataPage, isMap: true }),
      ]);
    } catch {
      return undefined;
    }
  })();
  if (!loaded) {
    return turn.isStale?.() ? { kind: "stale" } : { kind: "network_error" };
  }
  const [mapResult, target] = loaded;
  if (turn.isStale?.()) {
    return { kind: "stale" };
  }
  const mapFailure = _mapFailureOutcome(mapResult);
  if (mapFailure) {
    return mapFailure;
  }
  if (target.kind !== "editor" && target.kind !== "card") {
    return target;
  }
  if (
    target.kind === "editor" &&
    turn.dataPageEditor?.getState().activeDataPageId !== target.dataPageId
  ) {
    return { kind: "no_current" };
  }
  return _applyTarget({ ...options, target });
}

type AddMapBlockOptions = {
  turn: DataAgentTurnOptions;
  cards: AgentDataPageBlockData[];
  dataPage: string;
  block: Extract<ChatGeneratedDataPageBlock, { kind: "Map" }>;
  signal?: AbortSignal;
};

async function _addMapBlock(
  options: Readonly<AddMapBlockOptions>,
): Promise<DataAgentDataPageBlockOutcome> {
  const { turn, cards, dataPage, block } = options;
  if (turn.isOffline) {
    return { kind: "map_unavailable" };
  }
  const openEditorId = turn.dataPageEditor?.activeDataPageId;
  if (dataPage.trim().toLowerCase() === "current" && openEditorId) {
    return _addOpenCurrentMap({
      turn,
      cards,
      block,
      openEditorDataPageId: openEditorId,
      signal: options.signal,
    });
  }
  return _addNamedMapBlock(options);
}

async function _findNonMapTarget(
  options: Readonly<{
    turn: DataAgentTurnOptions;
    requested: string;
  }>,
) {
  try {
    return await _findTarget({
      turn: options.turn,
      requested: options.requested,
      isMap: false,
    });
  } catch (error) {
    if (options.turn.isStale?.()) {
      return { kind: "stale" as const };
    }
    throw error;
  }
}

async function _addNonMapBlock(
  options: Readonly<{
    turn: DataAgentTurnOptions;
    cards: AgentDataPageBlockData[];
    request: AddDataPageBlockRequest;
  }>,
): Promise<DataAgentDataPageBlockOutcome> {
  const target = await _findNonMapTarget({
    turn: options.turn,
    requested: options.request.dataPage,
  });
  if (options.turn.isStale?.()) {
    return { kind: "stale" };
  }
  if (target.kind !== "editor" && target.kind !== "card") {
    return target;
  }
  return _applyTarget({
    turn: options.turn,
    signal: options.request.signal,
    cards: options.cards,
    block: options.request.block,
    target,
  });
}

/**
 * Places one data page block for the current agent turn and returns the
 * host outcome, or throws an `AbortError` when the run was stopped. Called
 * by `createConversationAgentHost`.
 */
export async function addAgentDataPageBlock(
  options: Readonly<{
    turn: DataAgentTurnOptions;
    cards: AgentDataPageBlockData[];
    request: AddDataPageBlockRequest;
  }>,
): Promise<DataAgentDataPageBlockOutcome> {
  const { turn, request } = options;
  _throwIfRunStopped({ turn, signal: request.signal });
  if (turn.isStale?.()) {
    return { kind: "stale" };
  }
  if (request.block.kind === "Map") {
    return _addMapBlock({
      turn,
      cards: options.cards,
      dataPage: request.dataPage,
      block: request.block,
      signal: request.signal,
    });
  }
  return _addNonMapBlock(options);
}
