import type { ChatGeneratedDashboardBlock } from "$/types/chat.types";
import type { EvalQuestion } from "../EvalQuestion";
import type { EvalQueryResult } from "../runtime/EvalDatabase";

/** Tokens and billed cost across every model call in one question. */
export type EvalUsage = {
  calls: number;
  promptTokens: number;
  cachedPromptTokens: number;
  completionTokens: number;
  reasoningTokens: number;
  cost: number;
};

/** One question the assistant asked, and what the simulated user answered. */
export type EvalClarification = {
  kind: "fixed_options" | "free_text" | "discovery";
  question: string;
  answer: string;
  /** Answered by the client on its own, without showing the user a card. */
  isAutomatic: boolean;
};

/** A block the assistant added to a dashboard, as the harness recorded it. */
export type EvalDashboardWrite = {
  dashboardId: string;
  /**
   * `editor`: added unsaved to the dashboard open in the editor. `card`:
   * saved to another dashboard after the user confirmed its card.
   */
  via: "editor" | "card";
  block: ChatGeneratedDashboardBlock;
  /** A DataViz block's result, from its SQL run in DuckDB. */
  result?: EvalQueryResult;
  /** Why a DataViz block's SQL has no result. */
  error?: string;
};

/** Everything one question produced, for grading and the report. */
export type EvalAnswer = {
  /** The last SQL the harness ran for the user, after alias rewriting. */
  finalSql?: string;
  /** Chart type, when the answer was shown as a chart. */
  vizType?: string;
  result?: EvalQueryResult;
  /** Why no result: the query failed, or the assistant only replied in text. */
  error?: string;
  assistantText: string;
  clarifications: EvalClarification[];
  /** Consent prompts the user would have seen before data crossed. */
  consentPrompts: number;
  /** Times the user was asked to share column labels. */
  sharingPrompts?: number;
  /** Everything `describe_columns` told the model, as it read it. */
  columnDescriptions?: readonly string[];
  /** Stored data values sent to the model (matched or picked lookups). */
  valuesSentToModel: string[];
  /** Names of the tools the model called, in order. */
  toolNames: readonly string[];
  usage: EvalUsage;
  latencyMs: number;
  /** Blocks added to dashboards while answering, in order. */
  dashboardWrites?: EvalDashboardWrite[];
  /**
   * On a Try again question, the first attempt. The answer itself is the
   * second attempt's.
   */
  firstAttempt?: Omit<EvalAnswer, "result" | "firstAttempt">;
};

/** One conversation: follow-up questions see the earlier turns. */
export type EvalConversation = {
  ask: (question: EvalQuestion) => Promise<EvalAnswer>;
};

/** A chat harness under test, behind one interface. */
export type EvalHarness = {
  /** Short label for reports, such as `baseline:anthropic/claude-sonnet-5`. */
  label: string;
  startConversation: () => EvalConversation;
  close: () => Promise<void>;
};

/** Usage with no calls, for adding up. */
export const EMPTY_EVAL_USAGE: EvalUsage = {
  /** Calls exposed by `EMPTY_EVAL_USAGE`. */
  calls: 0,
  /** Prompt tokens exposed by `EMPTY_EVAL_USAGE`. */
  promptTokens: 0,
  /** Cached prompt tokens exposed by `EMPTY_EVAL_USAGE`. */
  cachedPromptTokens: 0,
  /** Completion tokens exposed by `EMPTY_EVAL_USAGE`. */
  completionTokens: 0,
  /** Reasoning tokens exposed by `EMPTY_EVAL_USAGE`. */
  reasoningTokens: 0,
  /** Cost exposed by `EMPTY_EVAL_USAGE`. */
  cost: 0,
};

/** Adds two usage totals. */
export function addEvalUsage(left: EvalUsage, right: EvalUsage): EvalUsage {
  return {
    calls: left.calls + right.calls,
    promptTokens: left.promptTokens + right.promptTokens,
    cachedPromptTokens: left.cachedPromptTokens + right.cachedPromptTokens,
    completionTokens: left.completionTokens + right.completionTokens,
    reasoningTokens: left.reasoningTokens + right.reasoningTokens,
    cost: left.cost + right.cost,
  };
}
