import { DataAgentFeature } from "@/lib/agent/dataAgent/browser/DataAgentFeature";
import { claimTurnAtAdapterEntry, ownsAgentTurnClaim } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/turnOwnershipTracker";
import type { ChatPageContext } from "$/models/chat/ChatPageContext/ChatPageContext";
import type { Gadget } from "$/models/gadgets/Gadget/Gadget";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { ChatSessionKind } from "@/components/ChatPanel/ChatSessionIndex/ChatSessionIndex";
import type { DashboardEditorAppState } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditorStateManager";
import type { ChatModelRunResult } from "@assistant-ui/react";
import type { CreateChatModelAdapterOptions } from "./createChatModelAdapter";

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


/** Captures and claims the ask before any gadget or consent setup. */
export function captureChatTurnSnapshot(options: {
  adapterOptions: Readonly<CreateChatModelAdapterOptions>;
  abortSignal?: AbortSignal;
}): TurnContextSnapshot {
  const { adapterOptions, abortSignal } = options;
  const generation = adapterOptions.chatGenerationRef.current;
  const isGenerationStale = (): boolean => {
    return (
      adapterOptions.chatGenerationRef.current !== generation ||
      Boolean(abortSignal?.aborted)
    );
  };
  const sessionKind = adapterOptions.sessionKindRef.current;
  const isAgentTurn = sessionKind === "data" && DataAgentFeature.isEnabled();
  const workspaceId = adapterOptions.workspaceIdRef.current;
  const ownershipClaim = isAgentTurn ? claimTurnAtAdapterEntry({
    workspaceId, chatGeneration: generation, abortSignal, isStale: isGenerationStale,
  }) : undefined;
  const isTurnStale = (): boolean => {
    return isGenerationStale() || (isAgentTurn && (!ownershipClaim || !ownsAgentTurnClaim({ workspaceId, ownershipClaim })));
  };
  return {
    ownershipClaim,
    generation,
    turnId: crypto.randomUUID(),
    editorRoute: adapterOptions.dashboardEditBridge?.getRoute(),
    abortSignal,
    isGenerationStale: isTurnStale,
    finishIfCurrent: (result) => {
      return isTurnStale() ? { content: [] } : result;
    },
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

