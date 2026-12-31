import type { PluginAiToolDeclaration } from "$/agent/dataAgent/pluginAiTools.types";
import type { ChatClientMessage } from "$/models/chat/ChatClientMessage/ChatClientMessage";
import type { ChatPageContext } from "$/models/chat/ChatPageContext/ChatPageContext";
import type { ChatResponse } from "$/models/chat/ChatResponse/ChatResponse";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { ConsentAck } from "$/types/chat.types";
import type { ChatSessionKind } from "@/components/ChatPanel/ChatSessionIndex/ChatSessionIndex";
import type { ChatAnalyticsPayloads } from "@/components/ChatPanel/useAvandarChatRuntime/ChatAnalyticsPayloads/ChatAnalyticsPayloads";
import type { RetryContextSource } from "@/components/ChatPanel/useAvandarChatRuntime/chatRuntimeTurnHelpers";
import type { TurnContextSnapshot } from "@/components/ChatPanel/useAvandarChatRuntime/createChatModelAdapter/captureChatTurnSnapshot";
import type { CreateChatModelAdapterOptions } from "@/components/ChatPanel/useAvandarChatRuntime/createChatModelAdapter/createChatModelAdapter";
import type { preparePendingConsentAcks } from "@/components/ChatPanel/useAvandarChatRuntime/createChatModelAdapter/preparePendingConsentAcks";
import type { TurnMessages } from "@/components/ChatPanel/useAvandarChatRuntime/createChatModelAdapter/prepareTurnMessages";
import type { DashboardSnapshot } from "@/components/ChatPanel/useAvandarChatRuntime/dashboardBlocks/dashboardSnapshotHelpers/dashboardSnapshotHelpers";
import type { DashboardEditRoute } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditBridgeContext";
import type { DashboardEditorAppState } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditorStateManager";
import type { ChatModelRunResult } from "@assistant-ui/react";

/** Inputs assembled once a turn passes consent and is ready to dispatch. */
export type DispatchTurnArgs = Readonly<{
  options: Readonly<CreateChatModelAdapterOptions>;
  snapshot: TurnContextSnapshot;
  turnMessages: TurnMessages;
  consumeConsentAcks: Awaited<ReturnType<typeof preparePendingConsentAcks>>;
  getPluginAiTools: () => readonly PluginAiToolDeclaration[];
  allocateDashboardToken: () => string;
  analyticsApp: ReturnType<typeof ChatAnalyticsPayloads.toAnalyticsApp>;
  isLocalMode: boolean;
  conversationScope: object;
  /** Records that a model has received the turn's question. */
  onQuestionSent: () => void;
}>;

/**
 * Applies one chat response to the app and returns what the chat shows,
 * unless the turn was canceled or overtaken. Built by
 * `createApplyResponseIfCurrent` and called by `runHostedChatPostTurn` and
 * the offline turn runner in `createChatModelAdapter`.
 */
export type ApplyResponseIfCurrent = (options: {
  response: ChatResponse.T;
  dashboardSnapshot?: DashboardSnapshot;
  onTurnApplied?: (retrySource: RetryContextSource) => void;
}) => Promise<ChatModelRunResult>;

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
  editorRoute?: DashboardEditRoute;
  abortSignal?: AbortSignal;
  allocateDashboardToken?: () => string;
  sessionKind: ChatSessionKind;
  consentAcks: readonly ConsentAck[];
  isGenerationStale: () => boolean;
  applyResponseIfCurrent: ApplyResponseIfCurrent;
  runOfflineTurn: () => Promise<ChatModelRunResult>;
}>;
