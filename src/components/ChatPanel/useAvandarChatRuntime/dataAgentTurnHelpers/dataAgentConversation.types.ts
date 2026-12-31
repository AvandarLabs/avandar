import type { DataAgentDataset } from "$/agent/dataAgent/buildDataAgentSystemPrompt";
import type { PluginAiToolDeclaration } from "$/agent/dataAgent/pluginAiTools.types";
import type { AgentGadgetContext } from "$/agent/mentions/AgentGadgetContext";
import type { AgentPageContext } from "$/agent/pageContext/AgentPageContext";
import type { AnalyticsApp } from "$/analytics/AnalyticsEvents/AnalyticsEvents.types";
import type { ChatClientMessage } from "$/models/chat/ChatClientMessage/ChatClientMessage";
import type { Gadget } from "$/models/gadgets/Gadget/Gadget";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { ChatPanelStateManager } from "@/components/ChatPanel/ChatPanelStateManager/ChatPanelStateManager";
import type { AgentDashboardBlockData } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/AgentDashboardBlock";
import type { AgentQueryResultData } from "@/components/ChatPanel/ChatThread/AgentQueryResultPart/AgentQueryResult";
import type { ChatRuntimeCopy } from "@/components/ChatPanel/useAvandarChatRuntime/chatRuntimeTurnHelpers";
import type { DashboardSnapshot } from "@/components/ChatPanel/useAvandarChatRuntime/dashboardBlocks/dashboardSnapshotHelpers/dashboardSnapshotHelpers";
import type { TurnOwnershipClaim } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/TurnOwnershipTracker";
import type { DataAgent } from "@/lib/agent/dataAgent/createDataAgent/createDataAgent";
import type { SqlPlaceholderVault } from "@/lib/agent/dataAgent/pagePrivacy/SqlPlaceholderVault";
import type {
  DashboardEditBridge,
  DashboardEditRoute,
} from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditBridgeContext";
import type {
  DashboardEditorAppState,
  DashboardEditorStateManager,
} from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditorStateManager";
import type { DataExplorerStateManager } from "@/views/DataExplorerApp/DataExplorerStateManager/DataExplorerStateManager";
import type { useSqlToStructuredQuery } from "@/views/DataExplorerApp/QueryForm/useSqlToStructuredQuery";
import type { MutableRefObject } from "react";

/**
 * The chat's attached gadgets and what every gadget the thread mentions
 * holds, loaded once when the turn starts.
 */
export type AgentTurnGadgetContext = {
  /** The tray, in order. */
  attachedRefs: readonly Gadget.Ref[];
  /**
   * Each referenced gadget's context by `ChatMentionToken.buildRefKey`, or
   * undefined when loading failed. Then the turn sends no attached or
   * mentioned block and names every mention as unavailable.
   */
  contexts: ReadonlyMap<string, AgentGadgetContext> | undefined;
};

/** Per-conversation opaque references (`[dashboard N]`) for hosted turns. */
export type HostedDashboardAliasRegistry = {
  /** Monotonic dashboardId -> `[dashboard N]` mapping (never reassigned). */
  byId: Map<string, string>;
  /** Active `[dashboard n]` -> dashboardId mappings for the current turn. */
  activeByAlias: Map<string, string>;
  /** Current device-local names, used only when restoring active references. */
  nameById: Map<string, string>;
  /** IDs whose current page draft name wins over saved gadget/card names. */
  authoritativeIds: Set<string>;
  /** Raw dashboard names seen in this conversation, for text masking only. */
  maskedNames: Map<string, string>;
  /**
   * Aliases captured once from stored history before this conversation began.
   */
  readonly shadowedAliases: ReadonlySet<string>;
  nextIndex: number;
};

/** The chat runtime pieces a data agent turn uses, online or offline. */
export type DataAgentTurnOptions = {
  /** Validated outer-entry ask order, shared by hosted and offline runners. */
  ownershipClaim?: TurnOwnershipClaim;
  /** Scoped opaque dashboard aliases for hosted turns. */
  dashboardAliases?: HostedDashboardAliasRegistry;
  /** Initial hosted ask stays guarded until a first ask commits. */
  isInitialConversationAsk?: boolean;
  /**
   * Aborts when this turn's ask is stopped or a newer turn takes over. Set
   * when the ask starts, so a turn still in setup has none.
   */
  turnCancelSignal?: AbortSignal;
  apiMessages: readonly ChatClientMessage.T[];
  workspaceId: Workspace.Id;
  currentUser: User.T | undefined;
  /** Identifies the conversation; a new chat gets a new agent. */
  chatGeneration: number;
  /**
   * Per-adapter identity isolating in-memory conversations across remounted or
   * side-by-side runtimes. Omitted by direct helper callers, which share the
   * runner's default map keyed by workspace, user, session, and generation.
   */
  conversationScope?: object;
  /** Receives the completed hosted turn's page-value mask for its title. */
  titleMaskRef?: MutableRefObject<((text: string) => string) | undefined>;
  parseSqlRef: MutableRefObject<
    ReturnType<typeof useSqlToStructuredQuery>["parseSql"]
  >;
  dataExplorerDispatch: ReturnType<typeof DataExplorerStateManager.useDispatch>;
  chatPanelDispatch: ReturnType<typeof ChatPanelStateManager.useDispatch>;
  /**
   * What is on screen for this turn. Decides where an online turn's query
   * results go: the Data Explorer when the user is on it, the chat
   * everywhere else, including when the page is unknown.
   */
  pageContext?: AgentPageContext;
  /**
   * The page's app as `chat.message_sent` records it. A shown query's
   * `chat.sql_generated` names it, unless the query went to the Data
   * Explorer.
   */
  analyticsApp?: AnalyticsApp;
  /**
   * True for a turn answered by the offline models. Its answer is marked as
   * offline. Its results go where an online turn's do once it carries a page
   * context.
   */
  isOffline?: boolean;
  /**
   * Set when the chat has attached gadgets or the thread mentions any.
   * `apiMessages` then still hold ref tokens: only the agent path reads
   * them, and it converts them with the conversation's vault.
   */
  gadgetContext?: AgentTurnGadgetContext;
  /**
   * The question as labels on this device show it, each mention as
   * `@Name`. Set when `apiMessages` already name their mentions for a
   * model (offline turns), so labels still read `@Name`.
   */
  questionLabel?: string;
  /**
   * The plugin AI tools installed in the workspace, read at the start of
   * every agent `ask`. The agent offers none when it is not set.
   */
  getPluginAiTools?: () => readonly PluginAiToolDeclaration[];
  /** The workspace's slug, for the API a plugin AI tool receives. */
  workspaceSlug?: string;
  /**
   * The dashboard editor when the turn started: the dashboard it shows, and
   * how to add a block to it unsaved. Absent where no editor is known.
   */
  dashboardEditor?: {
    activeDashboardId: string | undefined;
    dispatch: ReturnType<typeof DashboardEditorStateManager.useDispatch>;
    /** Reads the editor's state now, for a block's analytics payload. */
    getState: () => DashboardEditorAppState;
    bridge?: DashboardEditBridge;
    route?: DashboardEditRoute;
  };
  /** Turn-local identifier for dashboard edit delivery and snapshot binding. */
  turnId?: string;
  /** Device-local top-level dashboard anchor map for this turn. */
  dashboardSnapshot?: DashboardSnapshot;
  /** The chat session the turn belongs to, for its dashboard cards. */
  sessionId?: string;
  /**
   * The words for replies the agent has none for, already translated.
   * `chartNotBuilt` is the reply when a dashboard chart's query kept failing.
   */
  copy: Pick<ChatRuntimeCopy, "chartNotBuilt">;
  /**
   * True once the chat moved on (a reset or another session) and the turn's
   * reply will be thrown away. Then nothing about the reply is recorded.
   */
  isStale?: () => boolean;
  /** Runs when the agent's model is about to receive the question. */
  onQuestionSent?: () => void;
  /**
   * Aborts when the chat runtime stops this run: a newer message was sent or
   * the run was cancelled. Stops the agent, its query, and a consent prompt.
   */
  abortSignal?: AbortSignal;
};

/**
 * What a conversation's host reads on every call: the turn being answered
 * (the agent outlives each turn, so it must never keep the first one), the
 * results this turn added to the chat, and the placeholders that stand for
 * personal values in the page SQL this conversation's model has read.
 */
export type AgentConversationState = {
  /**
   * The last turn stopped by a follow-up or its own `abortSignal`. The host
   * ignores late query approvals while the ask settles, and the conversation
   * discards its reply, dashboard updates, and SQL analytics.
   */
  stoppedTurn?: DataAgentTurnOptions;
  turnRef: { current: DataAgentTurnOptions };
  results: AgentQueryResultData[];
  /**
   * Each turn's `results` list, oldest first, including this turn's. A
   * plugin AI tool off the Data Explorer reads the last result in them, so a
   * result an earlier turn showed stays on screen for the next one.
   */
  resultsByTurn: AgentQueryResultData[][];
  /**
   * Created with the conversation. Page blocks hide values with it, and the
   * host restores them before SQL runs. An offline conversation never
   * redacts, so its vault stays empty and restoring changes nothing.
   */
  sqlVault: SqlPlaceholderVault;
  /** Dashboard cards this turn added to the chat. Reset every turn. */
  dashboardCards: AgentDashboardBlockData[];
  /** Conversation-local monotonic token allocator for dashboard inventories. */
  allocateDashboardToken?: () => string;
  /**
   * The last query this turn showed, and where it went, for the turn's one
   * `chat.sql_generated`. Reset every turn, and cleared when a newer message
   * stops the run. A stopped turn never logs it, whatever this holds.
   */
  lastShownQuery?: { sql: string; app: AnalyticsApp | undefined };
};

/**
 * The user messages whose ask reached the agent, and how that ask ended.
 * `askConversationDataAgent` writes it once a submitted ask settles, through
 * `createAgentAskRecord`, and `getAgentTurnKind` reads it to classify the
 * next turn. Assistant messages are left out: a run a newer message stopped
 * can fill in its reply after the newer turn was sent without it.
 */
export type AgentAskRecord = {
  /** `chatMessagesKey` of the user messages in the turn's `apiMessages`. */
  threadKey: string;
  /** How many user messages that thread held. */
  messageCount: number;
  /** The ask completed while its turn was still current and running. */
  isKept: boolean;
};

/** One conversation's agent, the turn it is answering, and its results. */
export type DataAgentConversation = AgentConversationState & {
  dataAgent: DataAgent;
  /** True once the agent took a first ask, which carries the recap. */
  hasCommittedInitialRecap?: boolean;
  /**
   * The thread before a hosted conversation's first ask, held only until the
   * agent takes one, so a canceled first question stays out of the recap.
   */
  initialRecapPrefix?: readonly ChatClientMessage.T[];
  /** The thread `initialRecapPrefix` was last used for. */
  initialAttempt?: AgentAskRecord;
  /** Per-conversation opaque aliases (`Dashboard #1`, ...) for hosted turns. */
  dashboardAliases?: HostedDashboardAliasRegistry;
  /**
   * The datasets the agent was created with. Table aliases are positional,
   * so every page block in this conversation is built from this same list.
   */
  datasets: readonly DataAgentDataset[];
  /**
   * The page block last sent in full, to send "unchanged" instead of
   * repeats. Recorded once the agent has the turn's text, even if its answer
   * then failed, and not for a turn that failed before. An empty Data
   * Explorer's block that a device turn left out is not recorded.
   */
  lastPageBlock?: string;
  /**
   * The attached block the agent last took, to send "unchanged" or "cleared"
   * lines. Recorded on the same terms as `lastPageBlock`.
   */
  lastAttachedBlock?: string;
  /** The agent's run in progress, if any. A conversation runs one at once. */
  activeAsk?: Promise<unknown>;
  /**
   * Cancels the active ask, including preparation before Pi starts. Aborted
   * when the turn is stopped or a newer turn takes over.
   */
  activeAskController?: AbortController;
  /**
   * The last ask whose message reached the agent, used to classify retries
   * and include any unsent messages in a follow-up. In memory only, so a
   * reload or session switch forgets it.
   */
  lastAsk?: AgentAskRecord;
};

/** Options for `recordConversationAsk`. */
export type RecordConversationAskOptions<Reply> = {
  conversation: DataAgentConversation;
  turn: Readonly<DataAgentTurnOptions>;
  /** Runs the ask. `signal` aborts when the turn is stopped or overtaken. */
  ask: (signal: AbortSignal) => Promise<Reply>;
  onKept: () => void;
  onDiscarded?: () => void;
};
