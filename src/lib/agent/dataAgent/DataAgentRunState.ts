import type { ColumnLabelList } from "@/lib/agent/dataAgent/columnLabels/ColumnLabelList";
import type { CountedColumn } from "@/lib/agent/dataAgent/columnLabels/getCountedLabels/getCountedLabels";
import type { ColumnDescription } from "@/lib/agent/dataAgent/createDataAgentTools/createDescribeColumnsTool/makeColumnDescriptionText/makeColumnDescriptionText";
import type { DataAgentQueryOutcome } from "@/lib/agent/dataAgent/DataAgentHost";

/** One question card the agent showed, or a lookup it answered on its own. */
export type DataAgentQuestionRecord = {
  kind: "choice" | "values";
  question: string;
  answer: string;
  /** Answered on the device without showing the user a card. */
  isAutomatic: boolean;
};

/** The columns one `describe_columns` call told the model about. */
export type DescribedColumns = {
  /** The tool call whose result carries the description. */
  toolCallId: string;
  datasetId: string;
  /** The dataset's table name in the SQL that runs. */
  tableName: string;
  description: ColumnDescription;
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
    /** Shared columns the query narrows, which the reply must name. */
    countedColumns?: readonly CountedColumn[];
  };
  /**
   * The block this answer added or proposed. Set once: an answer adds one
   * block, and its summary is the reply. Saved maps record `mapPlacement`
   * so the browser renders localized copy without model-supplied text.
   */
  dashboardBlock?: {
    summary: string;
    /** Shared columns the chart narrows, which the reply must name. */
    countedColumns?: readonly CountedColumn[];
    mapPlacement?: "added_to_editor" | "card_shown";
  };
  /**
   * Everything `describe_columns` told the model in this conversation, so
   * later answers know which labels it has read, and a list the user stops
   * sharing can be taken out of the messages.
   */
  describedColumns?: readonly DescribedColumns[];
  /** Set once this answer has asked the model for a filter the app can read. */
  hasAskedForPlainFilter?: true;
  /**
   * Shared labels written in a query the app ran but could not read, per
   * column. The reply says the answer uses them.
   */
  unreadLabelUse?: readonly ColumnLabelList[];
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
 * still one. Described columns stay too, because the model still has them.
 */
export function beginDataAgentRun(
  previous: DataAgentRunState,
  message: string,
): DataAgentRunState {
  return {
    ...createDataAgentRunState(),
    describedColumns: previous.describedColumns,
    hasAskedForPlainFilter: undefined,
    unreadLabelUse: undefined,
    lastQuery: undefined,
    dashboardBlock: undefined,
    mapUnavailable: undefined,
    mapNetworkError: undefined,
    isStaleRun: undefined,
    shouldEndRun: undefined,
    userTexts: [...previous.userTexts, message],
  };
}
