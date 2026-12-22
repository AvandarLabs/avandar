import type { ChatClientMessage } from "$/models/chat/ChatClientMessage/ChatClientMessage";
import type { ChatPageContext } from "$/models/chat/ChatPageContext/ChatPageContext";
import type { ChatResponse } from "$/models/chat/ChatResponse/ChatResponse";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { ConsentAck } from "$/types/chat.types";
import type { ChatSessionKind } from "@/components/ChatPanel/ChatSessionIndex/ChatSessionIndex";
import type { RetryContextSource } from "@/components/ChatPanel/useAvandarChatRuntime/chatRuntimeTurnHelpers";
import type { CreateChatModelAdapterOptions } from "@/components/ChatPanel/useAvandarChatRuntime/createChatModelAdapter/createChatModelAdapter";
import type { DashboardSnapshot } from "@/components/ChatPanel/useAvandarChatRuntime/dashboardBlocks/dashboardSnapshot/dashboardSnapshot";
import type { DashboardEditorAppState } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditorStateManager";
import type { ChatModelRunResult } from "@assistant-ui/react";

/**
 * Inputs for the default hosted POST, including its conditional edit context.
 */
export type HostedChatPostTurnOptions = Readonly<{
  adapterOptions: Readonly<CreateChatModelAdapterOptions>;
  workspaceId: Workspace.Id;
  hostedChatMessages: readonly ChatClientMessage.T[];
  pageContext: ChatPageContext.T;
  dashboardEditorState?: DashboardEditorAppState;
  turnId?: string;
  editorRoute?: { dashboardId?: string; epoch: number };
  abortSignal?: AbortSignal;
  allocateDashboardToken?: () => string;
  sessionKind: ChatSessionKind;
  consentAcks: readonly ConsentAck[];
  isGenerationStale: () => boolean;
  applyResponseIfCurrent: (
    response: ChatResponse.T,
    dashboardSnapshot?: DashboardSnapshot,
    onTurnApplied?: (retrySource: RetryContextSource) => void,
  ) => Promise<ChatModelRunResult>;
  runOfflineTurn: () => Promise<ChatModelRunResult>;
}>;
