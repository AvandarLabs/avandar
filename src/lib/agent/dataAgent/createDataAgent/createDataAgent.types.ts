import type { DataAgentDataset } from "$/agent/dataAgent/buildDataAgentSystemPrompt";
import type { DataAgentPromptId } from "$/agent/dataAgent/dataAgentTools";
import type { PluginAiToolDeclaration } from "$/agent/dataAgent/pluginAiTools.types";
import type { RunPluginAiTool } from "@/lib/agent/dataAgent/createDataAgentTools/createPluginAiTool";
import type { DataAgentHost } from "@/lib/agent/dataAgent/DataAgentHost";
import type { DataAgentRunState } from "@/lib/agent/dataAgent/DataAgentRunState";
import type {
  Agent,
  StreamFn,
  ThinkingLevel,
} from "@earendil-works/pi-agent-core";
import type { Api, Model } from "@earendil-works/pi-ai";

/** A model and how hard it should think. */
export type DataAgentModelChoice = {
  model: Model<Api>;
  thinkingLevel: ThinkingLevel;
};

/**
 * Which models answer. `primary` answers first; `escalation`, when set, takes
 * over for the rest of an answer after a query fails or finds nothing.
 */
export type DataAgentModelPolicy = {
  primary: DataAgentModelChoice;
  escalation?: DataAgentModelChoice;
};

/** Tokens and billed cost of the model calls behind one answer. */
export type DataAgentUsage = {
  calls: number;
  inputTokens: number;
  cachedInputTokens: number;
  outputTokens: number;
  reasoningTokens: number;
  cost: number;
};

/**
 * Why an answer has no text of its own. The code that shows the reply
 * writes the words, in the user's language.
 *
 * - `chart_not_built`: a chart's query kept failing until the query cap.
 * - `map_unavailable`: a Map block was invalid, refused, or unavailable.
 * - `map_network_error`: a map or dashboard access check hit a network error.
 * - `map_no_current`: no open dashboard was available to place the map.
 * - `map_target_unavailable`: the named dashboard was missing or uneditable.
 */
export type DataAgentReplyFailure =
  | "chart_not_built"
  | "map_unavailable"
  | "map_network_error"
  | "map_no_current"
  | "map_target_unavailable";

/** What one user message produced. */
export type DataAgentReply = {
  /**
   * The text to show: the model's reply, or the query summary. Empty when
   * `failure` is set.
   */
  text: string;
  /** Set when the answer failed in a way the reader must be told. */
  failure?: DataAgentReplyFailure;
  state: DataAgentRunState;
  usage: DataAgentUsage;
  /** Models that answered, in order. */
  modelIds: string[];
};

/** One structured user turn inspected for offline intent recovery. */
export type DataAgentPriorUserTurn = {
  text: string;
  /** User text with structured mention labels neutralized for intent checks. */
  intentText?: string;
  /** False when the raw message carried an unknown or non-dataset mention. */
  allowDatasetMention?: boolean;
};

/** Optional per-ask metadata passed alongside the formatted prompt text. */
export type DataAgentAskOptions = {
  /** The latest user message without any prepended conversation recap. */
  latestUserText?: string;
  /** Latest user text with structured mention labels neutralized for intent. */
  latestIntentText?: string;
  /** False when the raw message carried an unknown or non-dataset mention. */
  latestAllowDatasetMention?: boolean;
  /** Immediately preceding structured user message when restoring a session. */
  previousUserText?: string;
  /**
   * Consecutive prior structured user turns (oldest first, view changes
   * omitted) when restoring or rebuilding a session, used to recover chained
   * offline map follow-up intent without parsing recap text.
   */
  priorUserTurns?: readonly DataAgentPriorUserTurn[];
  /**
   * Tells the offline model which language to write in. Absent when it
   * should write English, and online, where the agent's prompt covers it.
   */
  languageInstruction?: string;
};

/** A data agent bound to one conversation. */
export type DataAgent = {
  agent: Agent;
  /** Asks the agent, stopping the run if the optional signal aborts. */
  ask: (
    options: Readonly<{
      message: string;
      askOptions?: DataAgentAskOptions;
      signal?: AbortSignal;
    }>,
  ) => Promise<DataAgentReply>;
};

/** Options for creating a data agent. */
export type CreateDataAgentOptions = {
  datasets: readonly DataAgentDataset[];
  host: DataAgentHost;
  policy: DataAgentModelPolicy;
  streamFn: StreamFn;
  /** Today's date as `YYYY-MM-DD`, for relative periods. */
  today: string;
  /** Lets providers route a conversation's calls to one prompt cache. */
  sessionId?: string;
  /**
   * The prompt version of the local system prompt this agent builds (the
   * offline agent and evals). The online proxy builds its own prompt from
   * the version in its URL. Defaults to `DATA_AGENT_PROMPT_ID`.
   */
  promptId?: DataAgentPromptId;
  /**
   * Rows the model sees after each query, to check its answer. Only for a
   * model on the user's device; a hosted model never sees rows.
   */
  previewRowCount?: number;
  /**
   * `plan`: the model answers with `plan_query` (slots that code turns into
   * SQL) and keeps `run_query` for what a plan cannot express. For small
   * on-device models. Default `sql`.
   */
  queryTools?: "sql" | "plan";
  /**
   * The plugin AI tools installed in the workspace. Read at the start of
   * every `ask`, so a plugin installed mid-conversation is offered on the
   * next message. Default: none.
   */
  getPluginAiTools?: () => readonly PluginAiToolDeclaration[];
  /** Runs a plugin AI tool the model calls. Without it, none is offered. */
  runPluginAiTool?: RunPluginAiTool;
  /**
   * Whether the next `ask` lists `add_dashboard_block`, for a prompt version
   * that serves it. Read at the start of every `ask`. A model that reads a
   * long tool list less well, such as the offline one, lists it only on
   * turns that can use it. Default: always listed.
   */
  shouldOfferDashboardTool?: () => boolean;
};
