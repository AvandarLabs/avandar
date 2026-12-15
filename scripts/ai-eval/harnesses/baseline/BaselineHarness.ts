import { omit } from "@avandar/utils";
import { getGadgetTypeName } from "$/agent/mentions/AgentGadgetContext";
import { ChatMentionToken } from "$/agent/mentions/ChatMentionToken";
import { buildRetryContext } from "@/components/ChatPanel/useAvandarChatRuntime/chatRuntimeTurnHelpers";
import { isSchemaAnswerTurn } from "@/lib/agent/schemaAnswer/isSchemaAnswerTurn";
import { COVID_WORKSPACE_SCHEMA } from "../../covid/covidWorkspace";
import { addEvalUsage, EMPTY_EVAL_USAGE } from "../EvalHarness";
import { answerBaselineClarification } from "./baselineClarifications";
import { toBaselinePageContext } from "./baselinePageContext";
import {
  applyBaselineDashboardBlock,
  applyBaselineSql,
  BASELINE_COPY,
  getAppliedBaselineSql,
} from "./baselineTurnHelpers";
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

type BaselineAttemptOptions = {
  state: BaselineConversationState;
  question: EvalQuestion;
};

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
  options: Readonly<{ state: BaselineConversationState; answer: EvalAnswer }>,
): Promise<DenoChatTurnResponse> {
  const { state, answer } = options;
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

async function _applyClarification(
  options: Readonly<
    BaselineAttemptOptions & {
      assistantText: string;
      clarification: BaselineClarification;
      answer: EvalAnswer;
    }
  >,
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

type FinishTextReplyOptions = {
  state: BaselineConversationState;
  answer: EvalAnswer;
  text: string;
  error?: string;
};

function _finishTextReply(options: Readonly<FinishTextReplyOptions>): true {
  options.state.messages.push({ role: "assistant", content: options.text });
  options.answer.assistantText = options.text;
  if (options.error !== undefined) {
    options.answer.error = options.error;
  }
  return true;
}

function _isSchemaReply(messages: readonly BaselineThreadMessage[]): boolean {
  return isSchemaAnswerTurn(
    messages.flatMap((message) => {
      return message.role === "user" ? [message.content] : [];
    }),
  );
}

/** Runs one model call and applies it. Returns true when answered. */
async function _runModelTurn(
  options: Readonly<BaselineAttemptOptions & { answer: EvalAnswer }>,
): Promise<boolean> {
  const { state, question, answer } = options;
  const response = await _callModel({ state, answer });
  const result = response.result;
  if (!result) {
    answer.error = `Chat request failed: ${response.error ?? "no response"}`;
    return true;
  }
  if (await applyBaselineDashboardBlock({ state, result, answer })) {
    return true;
  }
  const appliedSql = getAppliedBaselineSql({ result, context: state.context });
  if (appliedSql && _isSchemaReply(state.messages)) {
    return _finishTextReply({ state, answer, text: result.assistantText });
  }
  if (appliedSql) {
    await applyBaselineSql({
      state,
      appliedSql,
      assistantText: result.assistantText,
      answer,
    });
    return true;
  }
  if (result.clarification) {
    return _applyClarification({
      state,
      question,
      assistantText: result.assistantText,
      clarification: result.clarification,
      answer,
    });
  }
  const text = result.dashboardBlock
    ? BASELINE_COPY.dashboardOnly
    : result.assistantText;
  return _finishTextReply({
    state,
    answer,
    text,
    error: "Answered in text without running a query",
  });
}

/** Runs model calls on the thread as it stands until answered. */
async function _runAttempt(
  options: Readonly<BaselineAttemptOptions>,
): Promise<EvalAnswer> {
  const { state, question } = options;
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
    const isDone = await _runModelTurn({ state, question, answer });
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
  options: Readonly<
    BaselineAttemptOptions & { tryAgain: NonNullable<EvalQuestion["tryAgain"]> }
  >,
): Promise<EvalAnswer> {
  const { state, question, tryAgain } = options;
  state.isFirstCardLeftOpen = tryAgain.isFirstCardUnanswered === true;
  const firstAttempt = await _runAttempt({ state, question });
  state.isFirstCardLeftOpen = false;
  const retryTurn = buildBaselineTryAgainTurn({
    messages: state.messages,
    lastResult: state.lastResult,
  });
  state.messages.splice(0, state.messages.length, ...retryTurn.messages);
  state.pendingRetryContext = retryTurn.retryContext;
  const secondAttempt = await _runAttempt({ state, question });
  return {
    ...secondAttempt,
    usage: addEvalUsage(firstAttempt.usage, secondAttempt.usage),
    firstAttempt: omit(firstAttempt, ["result", "firstAttempt"]),
  };
}

function _createBaselineConversation(
  options: Readonly<{
    runner: DenoChatTurnRunner;
    database: EvalDatabase;
    model: string;
  }>,
): EvalConversation {
  const state: BaselineConversationState = {
    runner: options.runner,
    database: options.database,
    model: options.model,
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
        return _runAttempt({ state, question });
      }
      return _askTryAgain({ state, question, tryAgain: question.tryAgain });
    },
  };
}

type CreateBaselineHarnessOptions = {
  repoRoot: string;
  openRouterApiKey: string;
  database: EvalDatabase;
  model: string;
};

/** Creates the baseline harness: today's `chat` edge function on one model. */
export function createBaselineHarness(
  options: Readonly<CreateBaselineHarnessOptions>,
): EvalHarness {
  const runner = createDenoChatTurnRunner(options);
  return {
    label: `baseline:${options.model}`,
    startConversation: () => {
      return _createBaselineConversation({
        runner,
        database: options.database,
        model: options.model,
      });
    },
    close: async () => {
      runner.close();
    },
  };
}
