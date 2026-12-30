import { emptyAbandonedResult } from "@/components/ChatPanel/useAvandarChatRuntime/createChatModelAdapter/emptyAbandonedResult";
import { TurnOwnershipTracker } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/TurnOwnershipTracker";
import { resolveChatRuntimeMode } from "@/components/ChatPanel/useAvandarChatRuntime/resolveChatRuntimeMode/resolveChatRuntimeMode";
import { DataAgentFeature } from "@/lib/agent/dataAgent/browser/DataAgentFeature";
import { LocalChatModelStore } from "@/stores/LocalChatModelStore/LocalChatModelStore";
import { OfflineModeStore } from "@/stores/OfflineModeStore/OfflineModeStore";
import type { ChatPageContext } from "$/models/chat/ChatPageContext/ChatPageContext";
import type { Gadget } from "$/models/gadgets/Gadget/Gadget";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { CreateChatModelAdapterOptions } from "./createChatModelAdapter";
import type { ChatSessionKind } from "@/components/ChatPanel/ChatSessionIndex/ChatSessionIndex";
import type { ChatTurnIdentity } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/conversationKeyHelpers";
import type { TurnOwnershipClaim } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/TurnOwnershipTracker";
import type { DashboardEditRoute } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditBridgeContext";
import type { DashboardEditorAppState } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditorStateManager";
import type { ChatModelRunResult } from "@assistant-ui/react";

/** Captured page, editor route and ownership for one outer adapter ask. */
export type TurnContextSnapshot = {
  ownershipClaim?: TurnOwnershipClaim;
  isClaimedTurn: boolean;
  ownershipBaselineSeq?: number;
  adapterEntrySeq?: number;
  /** Gives `runLocalChatTurn` a claim only while this entry remains current. */
  acquireOfflineOwnershipClaim: () => TurnContextSnapshot["ownershipClaim"];
  generation: number;
  turnId: string;
  editorRoute?: DashboardEditRoute;
  abortSignal?: AbortSignal;
  /** Whether the user left the chat this turn was asked in. */
  isGenerationStale: () => boolean;
  /**
   * Whether the turn must do nothing more: the user stopped it or left its
   * chat, or a newer turn overtook it.
   */
  isTurnAbandoned: () => boolean;
  /** Returns the result, or an empty one once the turn is abandoned. */
  finishIfCurrent: (result: ChatModelRunResult) => ChatModelRunResult;
  workspaceId: Workspace.Id;
  workspaceSlug: string;
  currentUser: User.T | undefined;
  currentPageContext: ChatPageContext.T;
  currentPathname: string;
  currentDashboardEditorState: DashboardEditorAppState;
  sessionKind: ChatSessionKind;
  /** The selected chat session, for the dashboard cards a turn reports. */
  sessionId: string | undefined;
  isAgentTurn: boolean;
  attachedRefs: readonly Gadget.Ref[];
};

type CaptureOwnershipGuardOptions = {
  adapterOptions: Readonly<CreateChatModelAdapterOptions>;
  /** Whose chat this turn belongs to, so its claim names its conversation. */
  identity: ChatTurnIdentity & { workspaceId: Workspace.Id };
  abortSignal?: AbortSignal;
  isAgentTurn: boolean;
  sessionKind: ChatSessionKind;
};

type AdapterEntryOrder = {
  ownershipBaselineSeq?: number;
  adapterEntrySeq?: number;
};
type OwnershipGuard = Pick<
  TurnContextSnapshot,
  | "ownershipClaim"
  | "isClaimedTurn"
  | "ownershipBaselineSeq"
  | "adapterEntrySeq"
  | "acquireOfflineOwnershipClaim"
  | "isGenerationStale"
  | "isTurnAbandoned"
  | "finishIfCurrent"
>;

function _isAgentReachable(options: CaptureOwnershipGuardOptions): boolean {
  if (options.sessionKind !== "data") {
    return false;
  }
  const bundleDownloaded = LocalChatModelStore.isBundleDownloaded();
  return (
    options.isAgentTurn ||
    resolveChatRuntimeMode({
      navigatorOnLine: navigator.onLine,
      isOfflineModeOn: OfflineModeStore.isOn(),
      isBundleDownloaded: bundleDownloaded,
    }).kind === "local" ||
    bundleDownloaded
  );
}

function _captureAdapterEntry(
  options: CaptureOwnershipGuardOptions,
): AdapterEntryOrder {
  if (options.sessionKind !== "data") {
    return {};
  }
  const { identity } = options;
  return {
    adapterEntrySeq: TurnOwnershipTracker.recordAdapterEntry(identity),
    ownershipBaselineSeq: TurnOwnershipTracker.peekLatestTurnClaim(identity),
  };
}

function _claimOfflineFallback(options: {
  entry: AdapterEntryOrder;
  claimOptions: Parameters<
    typeof TurnOwnershipTracker.claimTurnAtAdapterEntry
  >[0];
}): TurnContextSnapshot["ownershipClaim"] {
  const { entry, claimOptions } = options;
  return entry.adapterEntrySeq === undefined ||
    entry.ownershipBaselineSeq === undefined
    ? undefined
    : TurnOwnershipTracker.claimOfflineFallbackIfUnchanged({
        ...claimOptions,
        expectedSeq: entry.ownershipBaselineSeq,
        expectedEntrySeq: entry.adapterEntrySeq,
      });
}

function _isClaimLost(
  options: Readonly<{
    isClaimedTurn: boolean;
    ownershipClaim: TurnContextSnapshot["ownershipClaim"];
    workspaceId: Workspace.Id;
  }>,
): boolean {
  const { isClaimedTurn, ownershipClaim, workspaceId } = options;
  return (
    (isClaimedTurn || ownershipClaim !== undefined) &&
    (!ownershipClaim ||
      !TurnOwnershipTracker.ownsAgentTurnClaim({
        workspaceId,
        ownershipClaim,
      }))
  );
}

function _captureOwnershipGuard(
  options: CaptureOwnershipGuardOptions,
): OwnershipGuard {
  const { adapterOptions, identity, abortSignal } = options;
  const { workspaceId } = identity;
  const isGenerationStale = (): boolean => {
    return adapterOptions.chatGenerationRef.current !== identity.chatGeneration;
  };
  const entry = _captureAdapterEntry(options);
  const isClaimedTurn = _isAgentReachable(options);
  const claimOptions = {
    ...identity,
    abortSignal,
    isStale: isGenerationStale,
  };
  let ownershipClaim = isClaimedTurn
    ? TurnOwnershipTracker.claimTurnAtAdapterEntry(claimOptions)
    : undefined;
  const isTurnAbandoned = (): boolean => {
    return (
      Boolean(abortSignal?.aborted) ||
      isGenerationStale() ||
      _isClaimLost({ isClaimedTurn, ownershipClaim, workspaceId })
    );
  };
  return {
    ...entry,
    isClaimedTurn,
    ownershipClaim,
    acquireOfflineOwnershipClaim: () => {
      ownershipClaim ??= _claimOfflineFallback({ entry, claimOptions });
      return ownershipClaim;
    },
    isGenerationStale,
    isTurnAbandoned,
    finishIfCurrent: (result) => {
      return isTurnAbandoned() ? emptyAbandonedResult(result) : result;
    },
  };
}

type CapturedPageContext = Pick<
  TurnContextSnapshot,
  | "editorRoute"
  | "workspaceSlug"
  | "currentPageContext"
  | "currentPathname"
  | "currentDashboardEditorState"
>;

/** Page and editor values consumed by `captureChatTurnSnapshot`. */
function _capturePageContext(
  adapterOptions: Readonly<CreateChatModelAdapterOptions>,
): CapturedPageContext {
  return {
    editorRoute: adapterOptions.dashboardEditBridge?.getRoute(),
    workspaceSlug: adapterOptions.workspaceRef.current.slug,
    currentPageContext: adapterOptions.pageContextRef.current,
    currentPathname: adapterOptions.pathnameRef.current,
    currentDashboardEditorState: adapterOptions.dashboardEditorStateRef.current,
  };
}

/**
 * Records the page, editor, and user state at the moment a chat turn starts,
 * with guards that drop the turn's result once it is canceled or overtaken.
 * The adapter built by `createChatModelAdapter` calls it before any
 * asynchronous setup, so the whole turn works from the state the user sent
 * it in.
 */
export function captureChatTurnSnapshot(
  options: Readonly<{
    adapterOptions: Readonly<CreateChatModelAdapterOptions>;
    abortSignal?: AbortSignal;
  }>,
): TurnContextSnapshot {
  const { adapterOptions, abortSignal } = options;
  const generation = adapterOptions.chatGenerationRef.current;
  const sessionKind = adapterOptions.sessionKindRef.current;
  const isAgentTurn = sessionKind === "data" && DataAgentFeature.isEnabled();
  const workspaceId = adapterOptions.workspaceIdRef.current;
  const currentUser = adapterOptions.userRef.current;
  const sessionId = adapterOptions.activeSessionIdRef.current;
  const guards = _captureOwnershipGuard({
    adapterOptions,
    identity: {
      workspaceId,
      currentUser,
      sessionId,
      chatGeneration: generation,
    },
    abortSignal,
    isAgentTurn,
    sessionKind,
  });
  return {
    ...guards,
    generation,
    turnId: crypto.randomUUID(),
    ..._capturePageContext(adapterOptions),
    workspaceId,
    currentUser,
    abortSignal,
    sessionKind,
    sessionId,
    isAgentTurn,
    attachedRefs: isAgentTurn ? adapterOptions.contextTrayRef.current : [],
  };
}
