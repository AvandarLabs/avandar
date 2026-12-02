import { omit } from "@avandar/utils";
import { getGadgetTypeName } from "$/agent/mentions/AgentGadgetContext";
import { ChatMentionToken } from "$/agent/mentions/ChatMentionToken";
import { buildRetryContext } from "@/components/ChatPanel/useAvandarChatRuntime/chatRuntimeTurnHelpers";
import { reviewGeneratedSqlAssumptions } from "@/components/privacy/privacy-helpers/generatedSqlAssumptions/generatedSqlAssumptions";
import { isSchemaAnswerTurn } from "@/lib/agent/schemaAnswer/isSchemaAnswerTurn";
import { COVID_WORKSPACE_SCHEMA } from "../../covid/covidWorkspace";
import { runEvalSql } from "../../runtime/runEvalSql";
import { addEvalUsage, EMPTY_EVAL_USAGE } from "../EvalHarness";
import { answerBaselineClarification } from "./baselineClarifications";
import {
  getBaselineBlockOutcome,
  toBaselinePageContext,
} from "./baselinePageContext";
import { createDenoChatTurnRunner } from "./DenoChatTurnRunner";
import type { ChatRetryContext } from "$/types/chat.types";
import type { EvalQuestion } from "../../EvalQuestion";
import type { EvalDatabase } from "../../runtime/EvalDatabase";
import type { EvalAnswer, EvalConversation, EvalHarness } from "../EvalHarness";
import type {
  BaselineClarification,
  BaselineThreadMessage,
} from "./baselineClarifications";
import type { BaselinePageContext } from "./baselinePageContext";
import type {
  DenoChatTurnResponse,
  DenoChatTurnRunner,
} from "./DenoChatTurnRunner";
import type { RetryContextSource } from "@/components/ChatPanel/useAvandarChatRuntime/chatRuntimeTurnHelpers";

const MAX_MODEL_TURNS_PER_QUESTION = 6;

const COPY = {
  rows: "I ran the query. Your results are ready.",
  empty: "I ran the query, but no data matched it.",
  failed: "I ran the query, but it failed.",
  dashboardOnly:
    "I can only add that to a dashboard. Open a dashboard and ask me again there.",
};

/** What the first attempt records for a card the user left on screen. */
const UNANSWERED_CARD_ANSWER = "(unanswered)";

type BaselineConversationState = {
  runner: DenoChatTurnRunner;
  database: EvalDatabase;
  model: string;
  messages: BaselineThreadMessage[];
  context: BaselinePageContext;
  lastResult: DenoChatTurnResponse["result"];
  pendingRetryContext: ChatRetryContext | undefined;
  isFirstCardLeftOpen: boolean;
};

function _buildThreadText(
  assistantText: string,
  outcome: "rows" | "empty" | "failed",
): string {
  const prose = assistantText.replace(/```(?:sql)?[\s\S]*?```/gi, "").trim();
  if (prose.length === 0) {
    return COPY[outcome];
  }
  return outcome === "rows" ? prose : `${COPY[outcome]}\n\n${prose}`;
}

function _getAppliedSql(
  result: NonNullable<DenoChatTurnResponse["result"]>,
  context: BaselinePageContext,
): { sql: string; vizType?: string } | undefined {
  if (result.generatedSql?.sql) {
    return { sql: result.generatedSql.sql };
  }
  const block = result.dashboardBlock;
  if (
    block?.kind === "DataViz" &&
    getBaselineBlockOutcome(context, block).kind === "explorer_chart"
  ) {
    return { sql: block.sql, vizType: block.vizType };
  }
  return undefined;
}

/**
 * The thread and retry context today's chat sends when the user clicks Try
 * again on the latest answer.
 */
export function buildBaselineTryAgainTurn(
  options: Readonly<{
    messages: readonly BaselineThreadMessage[];
    lastResult: Readonly<RetryContextSource> | undefined;
  }>,
): {
  messages: BaselineThreadMessage[];
  retryContext: ChatRetryContext | undefined;
} {
  const isAssistantLast = options.messages.at(-1)?.role === "assistant";
  return {
    messages: isAssistantLast
      ? options.messages.slice(0, -1)
      : [...options.messages],
    retryContext: options.lastResult
      ? buildRetryContext(options.lastResult)
      : undefined,
  };
}

async function _callModel(
  state: BaselineConversationState,
  answer: EvalAnswer,
): Promise<DenoChatTurnResponse> {
  const retryContext = state.pendingRetryContext;
  state.pendingRetryContext = undefined;
  const response = await state.runner.runTurn({
    messages: state.messages,
    context: state.context,
    model: state.model,
    retryContext,
    schema: COVID_WORKSPACE_SCHEMA,
  });
  answer.usage = addEvalUsage(answer.usage, response.usage ?? EMPTY_EVAL_USAGE);
  state.lastResult = response.result;
  return response;
}

async function _applyDashboardBlock(
  state: BaselineConversationState,
  result: NonNullable<DenoChatTurnResponse["result"]>,
  answer: EvalAnswer,
): Promise<boolean> {
  const block = result.dashboardBlock;
  if (!block) {
    return false;
  }
  const outcome = getBaselineBlockOutcome(state.context, block);
  if (
    outcome.kind === "explorer_chart" ||
    outcome.kind === "dashboard_only"
  ) {
    return false;
  }
  state.messages.push({ role: "assistant", content: result.assistantText });
  answer.assistantText = result.assistantText;
  if (outcome.kind === "dropped") {
    answer.error = "Offered a dashboard block with no editor open";
    return true;
  }
  const sqlOutcome =
    block.kind === "DataViz"
      ? await runEvalSql(state.database, block.sql)
      : undefined;
  answer.dashboardWrites?.push({
    dashboardId: outcome.dashboardId,
    via: "editor",
    block,
    ...(sqlOutcome?.kind === "failed"
      ? { error: sqlOutcome.error }
      : sqlOutcome
        ? { result: sqlOutcome.result }
        : {}),
  });
  return true;
}

async function _applySql(
  state: BaselineConversationState,
  appliedSql: { sql: string; vizType?: string },
  assistantText: string,
  answer: EvalAnswer,
): Promise<void> {
  const review = reviewGeneratedSqlAssumptions({
    sql: appliedSql.sql,
    messages: state.messages,
  });
  answer.consentPrompts += review.needsApproval ? 1 : 0;
  const outcome = await runEvalSql(state.database, appliedSql.sql);
  const threadText = _buildThreadText(assistantText, outcome.kind);
  state.messages.push({ role: "assistant", content: threadText });
  answer.assistantText = threadText;
  answer.finalSql = appliedSql.sql;
  answer.vizType = appliedSql.vizType;
  const isOnExplorer = state.context.app === "data-explorer";
  if (outcome.kind === "failed") {
    answer.error = outcome.error;
    if (isOnExplorer) {
      state.context = {
        app: "data-explorer",
        lastSql: appliedSql.sql,
        lastError: outcome.error,
      };
    }
    return;
  }
  answer.result = outcome.result;
  if (isOnExplorer) {
    state.context = {
      app: "data-explorer",
      lastSql: appliedSql.sql,
      lastResultColumns: outcome.result.columns.map((column) => {
        return { name: column.name, dataType: column.type };
      }),
    };
  }
}

async function _applyClarification(
  options: Readonly<{
    state: BaselineConversationState;
    question: EvalQuestion;
    assistantText: string;
    clarification: BaselineClarification;
    answer: EvalAnswer;
  }>,
): Promise<boolean> {
  const { state, question, assistantText, clarification, answer } = options;
  state.messages.push({ role: "assistant", content: assistantText });
  if (!state.isFirstCardLeftOpen) {
    await answerBaselineClarification({
      database: state.database,
      messages: state.messages,
      question,
      clarification,
      answer,
    });
    return false;
  }
  state.isFirstCardLeftOpen = false;
  answer.assistantText = assistantText;
  answer.clarifications.push({
    kind: clarification.responseShape.kind,
    question: clarification.question,
    answer: UNANSWERED_CARD_ANSWER,
    isAutomatic: false,
  });
  return true;
}

/** Runs one model call and applies it. Returns true when answered. */
async function _runModelTurn(
  state: BaselineConversationState,
  question: EvalQuestion,
  answer: EvalAnswer,
): Promise<boolean> {
  const response = await _callModel(state, answer);
  if (!response.result) {
    answer.error = `Chat request failed: ${response.error ?? "no response"}`;
    return true;
  }
  if (await _applyDashboardBlock(state, response.result, answer)) {
    return true;
  }
  const appliedSql = _getAppliedSql(response.result, state.context);
  const userTexts = state.messages.flatMap((message) => {
    return message.role === "user" ? [message.content] : [];
  });
  if (appliedSql && isSchemaAnswerTurn(userTexts)) {
    const text = response.result.assistantText;
    state.messages.push({ role: "assistant", content: text });
    answer.assistantText = text;
    return true;
  }
  if (appliedSql) {
    await _applySql(state, appliedSql, response.result.assistantText, answer);
    return true;
  }
  const { clarification } = response.result;
  if (clarification) {
    return _applyClarification({
      state,
      question,
      assistantText: response.result.assistantText,
      clarification,
      answer,
    });
  }
  const text = response.result.dashboardBlock
    ? COPY.dashboardOnly
    : response.result.assistantText;
  state.messages.push({ role: "assistant", content: text });
  answer.assistantText = text;
  answer.error = "Answered in text without running a query";
  return true;
}

/** Runs model calls on the thread as it stands until answered. */
async function _runAttempt(
  state: BaselineConversationState,
  question: EvalQuestion,
): Promise<EvalAnswer> {
  const startedAt = performance.now();
  const answer: EvalAnswer = {
    assistantText: "",
    clarifications: [],
    consentPrompts: 0,
    valuesSentToModel: [],
    toolNames: [],
    usage: EMPTY_EVAL_USAGE,
    latencyMs: 0,
    dashboardWrites: [],
  };
  state.context = toBaselinePageContext(question) ?? state.context;
  for (let turn = 0; turn < MAX_MODEL_TURNS_PER_QUESTION; turn += 1) {
    const isDone = await _runModelTurn(state, question, answer);
    if (isDone) {
      return { ...answer, latencyMs: performance.now() - startedAt };
    }
  }
  return {
    ...answer,
    error: "Too many model turns without an answer",
    latencyMs: performance.now() - startedAt,
  };
}

async function _askTryAgain(
  state: BaselineConversationState,
  question: EvalQuestion,
  tryAgain: NonNullable<EvalQuestion["tryAgain"]>,
): Promise<EvalAnswer> {
  state.isFirstCardLeftOpen = tryAgain.isFirstCardUnanswered === true;
  const firstAttempt = await _runAttempt(state, question);
  state.isFirstCardLeftOpen = false;
  const retryTurn = buildBaselineTryAgainTurn({
    messages: state.messages,
    lastResult: state.lastResult,
  });
  state.messages.splice(0, state.messages.length, ...retryTurn.messages);
  state.pendingRetryContext = retryTurn.retryContext;
  const secondAttempt = await _runAttempt(state, question);
  return {
    ...secondAttempt,
    usage: addEvalUsage(firstAttempt.usage, secondAttempt.usage),
    firstAttempt: omit(firstAttempt, ["result", "firstAttempt"]),
  };
}

function _createBaselineConversation(
  runner: DenoChatTurnRunner,
  database: EvalDatabase,
  model: string,
): EvalConversation {
  const state: BaselineConversationState = {
    runner,
    database,
    model,
    messages: [],
    context: { app: "data-explorer" },
    lastResult: undefined,
    pendingRetryContext: undefined,
    isFirstCardLeftOpen: false,
  };
  return {
    ask: async (question: EvalQuestion): Promise<EvalAnswer> => {
      // Today's chat hears each mention by its type only (D42).
      state.messages.push({
        role: "user",
        content: ChatMentionToken.toModelText(
          question.prompt,
          getGadgetTypeName,
        ),
      });
      if (!question.tryAgain) {
        return _runAttempt(state, question);
      }
      return _askTryAgain(state, question, question.tryAgain);
    },
  };
}

/** Creates the baseline harness: today's `chat` edge function on one model. */
export function createBaselineHarness(
  options: Readonly<{
    repoRoot: string;
    openRouterApiKey: string;
    database: EvalDatabase;
    model: string;
  }>,
): EvalHarness {
  const runner = createDenoChatTurnRunner(options);
  return {
    label: `baseline:${options.model}`,
    startConversation: () => {
      return _createBaselineConversation(
        runner,
        options.database,
        options.model,
      );
    },
    close: async () => {
      runner.close();
    },
  };
}
