import { ASK_USER_TOOL } from "$/agent/dataAgent/dataAgentTools";
import { createStoppableHost } from "@/lib/agent/dataAgent/createStoppableHost/createStoppableHost";
import type { DataAgentHost } from "@/lib/agent/dataAgent/DataAgentHost";
import type { DataAgentRunState } from "@/lib/agent/dataAgent/DataAgentRunState";
import type { AgentTool, AgentToolResult } from "@earendil-works/pi-agent-core";

/** After this many questions in one answer, the agent chooses on its own. */
const MAX_QUESTIONS_PER_ANSWER = 2;

/** Options the card adds by itself, so the model should not repeat them. */
const CARD_BUILT_IN_OPTION_PATTERN =
  /^(something else|none of (the above|these)|other)\b/i;

/** What the model reads when the question card waits for the user. */
export const DEFERRED_ANSWER_TEXT =
  "The question is on the user's screen. Their answer will be their next message.";

type AskUserToolOptions = Readonly<{
  host: DataAgentHost;
  state: DataAgentRunState;
}>;

type AskUserParams = Readonly<{
  question: string;
  options: readonly string[];
  multi?: boolean;
}>;

/** The answer as the transcript records it. */
function _answerToText(
  answer: Awaited<ReturnType<DataAgentHost["askUser"]>>,
): string {
  if (answer.kind === "picked") {
    return answer.values.join(", ");
  }
  if (answer.kind === "typed") {
    return answer.text;
  }
  return answer.kind === "deferred" ? "(on screen)" : "(dismissed)";
}

function _recordAndBuildAnswerResult(
  options: Readonly<{
    state: DataAgentRunState;
    question: string;
    answer: Awaited<ReturnType<DataAgentHost["askUser"]>>;
  }>,
): AgentToolResult<undefined> {
  const { state, question, answer } = options;
  if (answer.kind === "deferred") {
    state.isWaitingForUser = true;
    state.hasTerminatedTurn = true;
    state.questions.push({
      kind: "choice",
      question,
      answer: "(on screen)",
      isAutomatic: false,
    });
    return {
      content: [{ type: "text", text: DEFERRED_ANSWER_TEXT }],
      details: undefined,
      terminate: true,
    };
  }
  const answerText = _answerToText(answer);
  state.questions.push({
    kind: "choice",
    question,
    answer: answerText,
    isAutomatic: false,
  });
  return {
    content: [
      {
        type: "text",
        text:
          answer.kind === "dismissed"
            ? "The user dismissed the question. Make a reasonable choice and say it in the summary."
            : `The user answered: ${answerText}`,
      },
    ],
    details: undefined,
  };
}

async function _executeAskUser({
  options,
  params,
}: Readonly<{
  options: AskUserToolOptions;
  params: AskUserParams;
}>): Promise<AgentToolResult<undefined>> {
  if (options.state.hasTerminatedTurn) {
    return {
      content: [
        { type: "text", text: "This turn has already completed an action." },
      ],
      details: undefined,
      terminate: true,
    };
  }
  const askedCount = options.state.questions.filter((question) => {
    return question.kind === "choice";
  }).length;
  if (askedCount >= MAX_QUESTIONS_PER_ANSWER) {
    return {
      content: [
        {
          type: "text",
          text: "Do not ask again. Make a reasonable choice, say it in the summary, and run the query.",
        },
      ],
      details: undefined,
    };
  }
  const answer = await options.host.askUser({
    question: params.question,
    options: params.options.filter((option) => {
      return !CARD_BUILT_IN_OPTION_PATTERN.test(option.trim());
    }),
    isMulti: params.multi ?? false,
    kind: "choice",
  });
  return _recordAndBuildAnswerResult({
    state: options.state,
    question: params.question,
    answer,
  });
}

/**
 * The tool that asks the user one question on a card and waits for the
 * answer, so the clarification and the query happen in one agent run.
 */
export function createAskUserTool(
  options: AskUserToolOptions,
): AgentTool<typeof ASK_USER_TOOL.parameters> {
  return {
    ...ASK_USER_TOOL,
    executionMode: "sequential",
    execute: async (_toolCallId, params, signal) => {
      const host = createStoppableHost({ host: options.host, signal });
      return _executeAskUser({ options: { ...options, host }, params });
    },
  };
}
