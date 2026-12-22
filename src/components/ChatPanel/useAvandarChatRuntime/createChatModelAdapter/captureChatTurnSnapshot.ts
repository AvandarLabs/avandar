import {
  claimTurnAtAdapterEntry,
  ownsAgentTurnClaim,
} from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/turnOwnershipTracker";
import { DataAgentFeature } from "@/lib/agent/dataAgent/browser/DataAgentFeature";
import type { ChatPageContext } from "$/models/chat/ChatPageContext/ChatPageContext";
import type { Gadget } from "$/models/gadgets/Gadget/Gadget";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { CreateChatModelAdapterOptions } from "./createChatModelAdapter";
import type { ChatSessionKind } from "@/components/ChatPanel/ChatSessionIndex/ChatSessionIndex";
import type { DashboardEditorAppState } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditorStateManager";
import type { ChatModelRunResult } from "@assistant-ui/react";

/** Captured page, editor route and ownership for one outer adapter ask. */
export type TurnContextSnapshot = {
  ownershipClaim?: { key: string; seq: number };
  generation: number;
  turnId: string;
  editorRoute?: { dashboardId?: string; epoch: number };
  abortSignal?: AbortSignal;
  isGenerationStale: () => boolean;
  finishIfCurrent: (result: ChatModelRunResult) => ChatModelRunResult;
  workspaceId: Workspace.Id;
  currentUser: User.T | undefined;
  currentPageContext: ChatPageContext.T;
  currentPathname: string;
  currentDashboardEditorState: DashboardEditorAppState;
  sessionKind: ChatSessionKind;
  isAgentTurn: boolean;
  attachedRefs: readonly Gadget.Ref[];
};

type CaptureOwnershipGuardOptions = {
  adapterOptions: Readonly<CreateChatModelAdapterOptions>;
  generation: number;
  abortSignal?: AbortSignal;
  isAgentTurn: boolean;
  workspaceId: Workspace.Id;
};

function _createGenerationGuard(
  options: Pick<
    CaptureOwnershipGuardOptions,
    "adapterOptions" | "generation" | "abortSignal"
  >,
): () => boolean {
  const { adapterOptions, generation, abortSignal } = options;
  return (): boolean => {
    return (
      adapterOptions.chatGenerationRef.current !== generation ||
      Boolean(abortSignal?.aborted)
    );
  };
}

function _captureOwnershipGuard(
  options: CaptureOwnershipGuardOptions,
): Pick<
  TurnContextSnapshot,
  "ownershipClaim" | "isGenerationStale" | "finishIfCurrent"
> {
  const { generation, abortSignal, isAgentTurn, workspaceId } = options;
  const isGenerationStale = _createGenerationGuard(options);
  const ownershipClaim = isAgentTurn
    ? claimTurnAtAdapterEntry({
        workspaceId,
        chatGeneration: generation,
        abortSignal,
        isStale: isGenerationStale,
      })
    : undefined;
  const isTurnStale = (): boolean => {
    return (
      isGenerationStale() ||
      (isAgentTurn &&
        (!ownershipClaim ||
          !ownsAgentTurnClaim({ workspaceId, ownershipClaim })))
    );
  };
  return {
    ownershipClaim,
    isGenerationStale: isTurnStale,
    finishIfCurrent: (result) => {
      return isTurnStale() ? { content: [] } : result;
    },
  };
}

/** Captures and claims the ask before any gadget or consent setup. */
export function captureChatTurnSnapshot(options: {
  adapterOptions: Readonly<CreateChatModelAdapterOptions>;
  abortSignal?: AbortSignal;
}): TurnContextSnapshot {
  const { adapterOptions, abortSignal } = options;
  const generation = adapterOptions.chatGenerationRef.current;
  const sessionKind = adapterOptions.sessionKindRef.current;
  const isAgentTurn = sessionKind === "data" && DataAgentFeature.isEnabled();
  const workspaceId = adapterOptions.workspaceIdRef.current;
  const guards = _captureOwnershipGuard({
    adapterOptions,
    generation,
    abortSignal,
    isAgentTurn,
    workspaceId,
  });
  return {
    ...guards,
    generation,
    turnId: crypto.randomUUID(),
    editorRoute: adapterOptions.dashboardEditBridge?.getRoute(),
    abortSignal,
    workspaceId: adapterOptions.workspaceIdRef.current,
    currentUser: adapterOptions.userRef.current,
    currentPageContext: adapterOptions.pageContextRef.current,
    currentPathname: adapterOptions.pathnameRef.current,
    currentDashboardEditorState: adapterOptions.dashboardEditorStateRef.current,
    sessionKind,
    isAgentTurn,
    attachedRefs: isAgentTurn ? adapterOptions.contextTrayRef.current : [],
  };
}
