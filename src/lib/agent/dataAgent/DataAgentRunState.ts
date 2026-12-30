import type {
  DataAgentDashboardBlockOutcome,
  DataAgentQueryOutcome,
} from "@/lib/agent/dataAgent/DataAgentHost";

/** Model-safe record of one dashboard edit applied or proposed in a turn. */
export type DataAgentDashboardAction = {
  kind: "rename" | "insert";
  outcome: DataAgentDashboardBlockOutcome;
  /** Model-safe proposed title (placeholders unexpanded) for rename actions. */
  title?: string;
};

/** One question card the agent showed, or a lookup it answered on its own. */
export type DataAgentQuestionRecord = {
  kind: "choice" | "values";
  question: string;
  answer: string;
  /** Answered on the device without showing the user a card. */
  isAutomatic: boolean;
};

/**
 * What happened while the agent answered one user message. The tools write
 * it; the agent reads it to decide on escalation, and callers read it for the
 * reply, analytics, and the eval.
 */
export type DataAgentRunState = {
  queryRuns: number;
  /** A query failed or came back empty, so a stronger model should retry. */
  needsEscalation: boolean;
  lastQuery?: {
    sql: string;
    summary: string;
    chart?: string;
    outcome: DataAgentQueryOutcome;
  };
  /**
   * The block this answer added or proposed. Set once: an answer adds one
   * block, and its summary is the reply. Saved maps record `mapPlacement`
   * so the browser renders localized copy without model-supplied text.
   */
  dashboardBlock?: {
    summary: string;
    mapPlacement?: "added_to_editor" | "card_shown";
  };
  /**
   * The dashboard edit (rename or insert) this answer accepted. Holds only
   * model-safe values so reply text can be rendered and unmasked for display.
   */
  dashboardAction?: DataAgentDashboardAction;
  skippedDashboardAction?: "rename" | "insert";
  dashboardChartFailedAtCap?: boolean;
  /** Set when a Map placement was invalid, refused, or unavailable. */
  mapUnavailable?: true;
  /** Set when a Map or dashboard check hit a connection error. */
  mapNetworkError?: true;
  /** Set when a tool stopped because the turn became stale. */
  isStaleRun?: true;
  /** Ends the current Pi run after the active tool batch finishes. */
  shouldEndRun?: true;
  questions: DataAgentQuestionRecord[];
  /** A question card is on screen, so the turn ends until the user answers. */
  isWaitingForUser: boolean;
  /**
   * True once a tool in the current turn has produced a terminating effect,
   * preventing later calls in the same sequential Pi batch from executing.
   */
  hasTerminatedTurn: boolean;
  /** Stored data values that were sent to the model (matched or picked). */
  valuesSentToModel: string[];
  /**
   * User texts of this conversation, oldest first. A query tool reads them
   * to tell a column question from a question about rows.
   */
  userTexts: string[];
};

/** A fresh run state for a new user message. */
export function createDataAgentRunState(): DataAgentRunState {
  return {
    queryRuns: 0,
    needsEscalation: false,
    questions: [],
    isWaitingForUser: false,
    hasTerminatedTurn: false,
    valuesSentToModel: [],
    userTexts: [],
  };
}

/**
 * The run state for one new user message. Query bookkeeping starts over, and
 * so do the last query and the dashboard block. Both are explicitly
 * undefined so that merging this into the live state clears the earlier
 * answer's values: an optional field left out of the result would survive
 * the merge. Earlier user texts stay, so a retry of a column question is
 * still one.
 */
export function beginDataAgentRun(
  options: Readonly<{
    previous: DataAgentRunState;
    message: string;
    latestQuestion?: string;
  }>,
): DataAgentRunState {
  const { previous, message, latestQuestion = message } = options;
  return {
    ...createDataAgentRunState(),
    lastQuery: undefined,
    dashboardBlock: undefined,
    dashboardAction: undefined,
    skippedDashboardAction: undefined,
    dashboardChartFailedAtCap: undefined,
    mapUnavailable: undefined,
    mapNetworkError: undefined,
    isStaleRun: undefined,
    shouldEndRun: undefined,
    userTexts: [...previous.userTexts, latestQuestion],
  };
}
