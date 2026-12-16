import { ChatMentionToken } from "$/agent/mentions/ChatMentionToken";
import { ExplorerPluginResultStore } from "@/lib/plugins/ExplorerPluginResultStore/ExplorerPluginResultStore";
import { MENTION_QUESTIONS } from "../../../covid/covidMentionQuestions";
import { PAGE_QUESTIONS } from "../../../covid/covidPageQuestions";
import type { AgentGadgetContext } from "$/agent/mentions/AgentGadgetContext";
import type { ChatGeneratedDashboardBlock } from "$/types/chat.types";
import type { EvalQuestion } from "../../../EvalQuestion";
import type { EvalConversation } from "../../EvalHarness";
import type { DataAgent } from "@/lib/agent/dataAgent/createDataAgent/createDataAgent";
import type {
  DataAgentHost,
  DataAgentUserAnswer,
} from "@/lib/agent/dataAgent/DataAgentHost";

/** Minimal question fixture shared across PiHarness conversation tests. */
export const QUESTION = {
  id: "Q01",
  category: "basic",
  prompt: "How many cases?",
  clarification: "not_needed",
  truth: {},
} as EvalQuestion;

/** QUESTION configured as a Try again eval case. */
export const TRY_AGAIN_QUESTION = {
  ...QUESTION,
  id: "T02",
  category: "try_again",
  tryAgain: {},
} as EvalQuestion;

/** Dashboard gadget context fixture for mention tests. */
export const DASHBOARD_CONTEXT: AgentGadgetContext = {
  kind: "dashboard",
  ref: {
    gadgetType: "dashboard",
    gadgetId: "1a2b3c4d-0001-4000-8000-000000000001",
    subId: null,
  },
  name: "COVID 2022",
  tiles: [{ title: "Deaths by month", chartType: "line", sql: "SELECT 1" }],
};

/** Dataset gadget context fixture for mention tests. */
export const DATASET_CONTEXT: AgentGadgetContext = {
  kind: "dataset",
  ref: {
    gadgetType: "dataset",
    gadgetId: "86440223-249d-4b3d-9be4-159a4e615e0a",
    subId: null,
  },
  name: "US deaths",
};

/** Looks up a page-context eval question by id. */
export function pageQuestionById(id: string): EvalQuestion {
  return PAGE_QUESTIONS.find((question) => {
    return question.id === id;
  })!;
}

/** Looks up a mention eval question by id. */
export function mentionQuestionById(id: string): EvalQuestion {
  return MENTION_QUESTIONS.find((candidate) => {
    return candidate.id === id;
  })!;
}

/** Extracts an XML-style `<tag>...</tag>` block from turn text. */
export function blockOf(text: string, tag: string): string {
  return text.match(new RegExp(`<${tag}>[\\s\\S]*?</${tag}>`))?.[0] ?? "";
}

/** Builds a mention question fixture with optional overrides. */
export function createMentionQuestion(
  overrides: Partial<EvalQuestion>,
): EvalQuestion {
  return {
    ...QUESTION,
    prompt: `Totals for ${ChatMentionToken.buildToken(DATASET_CONTEXT.ref)}`,
    attached: [DASHBOARD_CONTEXT],
    mentions: [DATASET_CONTEXT],
    ...overrides,
  };
}

/**
 * Builds a DataAgent double from its message log and `ask`. The fakes carry
 * only the fields the harness reads: the pi Agent class and the full reply
 * type are not implemented, so TypeScript cannot prove the fake is a DataAgent.
 */
function _createStubDataAgent(options: {
  messages: unknown[];
  ask: (message: string) => Promise<unknown>;
}): DataAgent {
  /* oxlint-disable-next-line avandar/no-double-assertion --
     The fake agent has only state.messages and the replies have only the
     fields the harness reads, so TS cannot prove they fit the DataAgent
     type. */
  return {
    agent: { state: { messages: options.messages } },
    ask: options.ask,
  } as unknown as DataAgent;
}

/**
 * A data agent whose answer records one billed model call, then fails the
 * way `createDataAgent` does when a later call is refused.
 */
export function createFailingAgent(): DataAgent {
  const messages: unknown[] = [];
  return _createStubDataAgent({
    messages,
    ask: async () => {
      messages.push(
        { role: "user", content: "How many cases?" },
        {
          role: "assistant",
          content: [],
          usage: {
            input: 100,
            output: 20,
            cacheRead: 30,
            cacheWrite: 0,
            reasoning: 5,
            cost: { total: 0.01 },
          },
        },
      );
      throw new Error("429 Too Many Requests");
    },
  });
}

/**
 * A data agent that records each message it is asked and, on its first
 * answer, runs the page's filter back through the host with the placeholder
 * the model read.
 */
export function createPlaceholderAgent(
  host: DataAgentHost,
  asked: string[],
): DataAgent {
  return _createStubDataAgent({
    messages: [],
    ask: async (text: string) => {
      asked.push(text);
      await host.showQuery({
        sql: `SELECT 1 FROM t WHERE "Admin2" = '<value 1>'`,
        summary: "Weekly",
      });
      await host.readColumnValues(
        `SELECT DISTINCT "Admin2" FROM t WHERE "Admin2" = '<value 1>'`,
      );
      return {
        text: "Done.",
        state: { questions: [], valuesSentToModel: [] },
        usage: {},
      };
    },
  });
}

/** A data agent that only records the text of each message it is asked. */
export function createRecordingAgent(asked: string[]): DataAgent {
  return _createStubDataAgent({
    messages: [],
    ask: async (text: string) => {
      asked.push(text);
      return {
        text: "Done.",
        state: { questions: [], valuesSentToModel: [] },
        usage: {},
      };
    },
  });
}

/** An agent that reads the store during `ask` and calls `fitRegression`. */
export function createFitAgent(
  seenDuringAsk: Array<ReturnType<typeof ExplorerPluginResultStore.get>>,
): DataAgent {
  const messages: unknown[] = [];
  return _createStubDataAgent({
    messages,
    ask: async () => {
      seenDuringAsk.push(ExplorerPluginResultStore.get());
      messages.push(
        { role: "user", content: "Fit y on x for the result on screen." },
        {
          role: "assistant",
          content: [
            { type: "toolCall", id: "1", name: "fitRegression", arguments: {} },
          ],
        },
      );
      return {
        text: "The slope is 2.",
        state: { questions: [], valuesSentToModel: [] },
        usage: {},
      };
    },
  });
}

/** A fake agent that adds `block` to `dashboard` once. */
export function createAddingAgent(
  host: DataAgentHost,
  request: { dashboard: string; block: ChatGeneratedDashboardBlock },
): DataAgent {
  return _createStubDataAgent({
    messages: [],
    ask: async () => {
      await host.addDashboardBlock!(request);
      return {
        text: "Added.",
        state: { questions: [], valuesSentToModel: [] },
        usage: {},
      };
    },
  });
}

/**
 * A data agent that records each message it is asked and, as the app's
 * Data Explorer would, ends each answer with `sql` on screen.
 */
export function createQueryingAgent(
  host: DataAgentHost,
  asked: string[],
  sql: string,
): DataAgent {
  return _createStubDataAgent({
    messages: [],
    ask: async (text: string) => {
      asked.push(text);
      await host.showQuery({ sql, summary: "Totals" });
      return {
        text: "Done.",
        state: { questions: [], valuesSentToModel: [], lastQuery: { sql } },
        usage: {},
      };
    },
  });
}

/**
 * A data agent that records each message and answers "First." then "Second.".
 * With `cardAnswers`, each ask shows one card first and records its answer.
 */
export function createTwoAttemptAgent(
  host: DataAgentHost,
  asked: string[],
  cardAnswers?: DataAgentUserAnswer[],
): DataAgent {
  return _createStubDataAgent({
    messages: [],
    ask: async (text: string) => {
      asked.push(text);
      if (cardAnswers) {
        cardAnswers.push(
          await host.askUser({
            question: "Which Georgia?",
            options: ["The US state", "The country"],
            isMulti: false,
            kind: "choice",
          }),
        );
      }
      return {
        text: asked.length === 1 ? "First." : "Second.",
        state: { questions: [], valuesSentToModel: [] },
        usage: {
          calls: 1,
          inputTokens: 10,
          cachedInputTokens: 0,
          outputTokens: 2,
          reasoningTokens: 0,
          cost: 0.001,
        },
      };
    },
  });
}

/** A two-attempt agent whose first ask fails on a model call. */
export function createFailingFirstAttemptAgent(
  host: DataAgentHost,
  asked: string[],
): DataAgent {
  const dataAgent = createTwoAttemptAgent(host, asked);
  return {
    ...dataAgent,
    ask: async (text: string) => {
      const reply = await dataAgent.ask(text);
      if (asked.length === 1) {
        throw new Error("429 Too Many Requests");
      }
      return reply;
    },
  } as DataAgent;
}

/** Asks mention questions sequentially in one conversation. */
export async function askMentionQuestionsInOrder(
  conversation: EvalConversation,
  ids: readonly string[],
): Promise<void> {
  for (const id of ids) {
    await conversation.ask(mentionQuestionById(id));
  }
}
