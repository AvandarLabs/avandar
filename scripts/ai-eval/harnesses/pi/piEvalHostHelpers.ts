/** Host, answer, and usage helpers for the Pi eval harness. */

import { detectPii } from "@/components/privacy/privacy-helpers/detectPii/detectPii";
import { resolveAgentDashboardTarget } from "@/lib/agent/dataAgent/dashboards/resolveAgentDashboardTarget";
import { runEvalSql } from "../../runtime/runEvalSql";
import { SimulatedUser } from "../../runtime/SimulatedUser";
import { EMPTY_EVAL_USAGE } from "../EvalHarness";
import {
  describeUnreadLabelUse,
  getColumnDescriptionsSince,
} from "./evalColumnSharingHelpers";
import type { ChatGeneratedDashboardBlock } from "$/types/chat.types";
import type { EvalQuestion } from "../../EvalQuestion";
import type { EvalDatabase, EvalQueryResult } from "../../runtime/EvalDatabase";
import type { EvalAnswer, EvalDashboardWrite, EvalUsage } from "../EvalHarness";
import type {
  DataAgent,
  DataAgentReply,
} from "@/lib/agent/dataAgent/createDataAgent/createDataAgent";
import type {
  AgentDashboardCandidate,
  AgentDashboardTarget,
} from "@/lib/agent/dataAgent/dashboards/resolveAgentDashboardTarget";
import type {
  DataAgentDashboardBlockOutcome,
  DataAgentHost,
  DataAgentQueryOutcome,
  DataAgentUserAnswer,
} from "@/lib/agent/dataAgent/DataAgentHost";
import type { AssistantMessage } from "@earendil-works/pi-ai";

/** Per-question mutable state captured by the eval host during one ask. */
export type QuestionRecorder = {
  question?: EvalQuestion;
  result?: EvalQueryResult;
  error?: string;
  vizType?: string;
  consentPrompts: number;
  sharingPrompts: number;
  dashboardWrites: EvalDashboardWrite[];
  /** Leaves the next card unanswered so the agent turn ends there. */
  isNextCardDeferred: boolean;
};

/** A recorder with nothing recorded yet, for `question`. */
export function startQuestion(
  question: EvalQuestion | undefined,
): QuestionRecorder {
  return {
    question,
    result: undefined,
    error: undefined,
    vizType: undefined,
    consentPrompts: 0,
    sharingPrompts: 0,
    dashboardWrites: [],
    isNextCardDeferred: false,
  };
}

function _toUserAnswer(
  answer: ReturnType<typeof SimulatedUser.answerOptions>,
): DataAgentUserAnswer {
  return answer.kind === "custom"
    ? { kind: "typed", text: answer.text }
    : { kind: "picked", values: [answer.value].flat() };
}

function _pageDashboardOf(
  question: EvalQuestion | undefined,
): AgentDashboardCandidate | undefined {
  const dashboard = question?.pageContext?.dashboard;
  return dashboard ? { id: dashboard.id, name: dashboard.name } : undefined;
}

function _contextDashboardsOf(
  question: EvalQuestion | undefined,
): AgentDashboardCandidate[] {
  return [...(question?.mentions ?? []), ...(question?.attached ?? [])].flatMap(
    (context) => {
      return context.kind === "dashboard"
        ? [{ id: context.ref.gadgetId, name: context.name }]
        : [];
    },
  );
}

async function _runBlockSql(
  options: Readonly<{
    database: EvalDatabase;
    block: ChatGeneratedDashboardBlock;
  }>,
): Promise<Pick<EvalDashboardWrite, "result" | "error">> {
  const { database, block } = options;
  if (block.kind !== "DataViz") {
    return {};
  }
  const outcome = await runEvalSql(database, block.sql);
  return outcome.kind === "failed"
    ? { error: outcome.error }
    : { result: outcome.result };
}

async function _placeEvalBlock(
  options: Readonly<{
    database: EvalDatabase;
    recorder: QuestionRecorder;
    target: AgentDashboardTarget;
    block: ChatGeneratedDashboardBlock;
  }>,
): Promise<DataAgentDashboardBlockOutcome> {
  const { target, recorder } = options;
  if (target.kind !== "editor" && target.kind !== "card") {
    return target;
  }
  const script = recorder.question?.card ?? { action: "confirm" };
  const picked =
    target.kind === "editor"
      ? target.dashboardId
      : (target.candidates.find((candidate) => {
          return candidate.id === script.pickDashboardId;
        }) ?? target.candidates[0])!.id;
  const isEditor = picked === recorder.question?.openEditorDashboardId;
  if (target.kind === "card" && script.action === "cancel") {
    return { kind: "card_shown" };
  }
  recorder.dashboardWrites.push({
    dashboardId: picked,
    via: isEditor ? "editor" : "card",
    block: options.block,
    ...(await _runBlockSql({
      database: options.database,
      block: options.block,
    })),
  });
  return { kind: target.kind === "editor" ? "added_to_editor" : "card_shown" };
}

async function _checkEvalQuery(
  options: Readonly<{ database: EvalDatabase; sql: string }>,
): Promise<DataAgentQueryOutcome> {
  const outcome = await runEvalSql(options.database, options.sql);
  return outcome.kind === "failed"
    ? outcome
    : {
        kind: outcome.kind,
        columns: outcome.result.columns,
        rowCount: outcome.result.rows.length,
      };
}

async function _addEvalDashboardBlock(
  options: Readonly<{
    database: EvalDatabase;
    recorder: QuestionRecorder;
    request: Readonly<{
      dashboard: string;
      block: ChatGeneratedDashboardBlock;
    }>;
  }>,
): Promise<DataAgentDashboardBlockOutcome> {
  const { database, recorder, request } = options;
  const question = recorder.question;
  const dashboards = question?.dashboards ?? [];
  const target = await resolveAgentDashboardTarget({
    requested: request.dashboard,
    openEditorDashboardId: question?.openEditorDashboardId,
    pageDashboard: _pageDashboardOf(question),
    contextDashboards: _contextDashboardsOf(question),
    loadWorkspaceDashboards: async () => {
      return dashboards;
    },
    canEdit: async (dashboardId) => {
      return dashboards.some((dashboard) => {
        return dashboard.id === dashboardId && dashboard.canEdit;
      });
    },
  });
  return _placeEvalBlock({ database, recorder, target, block: request.block });
}

async function _showEvalQuery(
  options: Readonly<{
    database: EvalDatabase;
    recorder: QuestionRecorder;
    request: Parameters<DataAgentHost["showQuery"]>[0];
  }>,
): Promise<DataAgentQueryOutcome> {
  const { database, recorder, request } = options;
  const outcome = await runEvalSql(database, request.sql);
  recorder.vizType = request.chart;
  if (outcome.kind === "failed") {
    recorder.result = undefined;
    recorder.error = outcome.error;
    return outcome;
  }
  recorder.result = outcome.result;
  recorder.error = undefined;
  return {
    kind: outcome.kind,
    columns: outcome.result.columns,
    rowCount: outcome.result.rows.length,
    previewRows: request.previewRowCount
      ? outcome.result.rows.slice(0, request.previewRowCount)
      : undefined,
  };
}

function _answerEvalCard(
  options: Readonly<{
    recorder: QuestionRecorder;
    request: Parameters<DataAgentHost["askUser"]>[0];
  }>,
): DataAgentUserAnswer {
  const { recorder, request } = options;
  if (recorder.isNextCardDeferred) {
    recorder.isNextCardDeferred = false;
    return { kind: "deferred" };
  }
  const script = recorder.question?.user;
  return _toUserAnswer(
    request.kind === "values"
      ? SimulatedUser.pickValues(
          request.options,
          script,
          recorder.question?.prompt ?? "",
        )
      : SimulatedUser.answerOptions(request.options, script),
  );
}

/** The data agent's host in the eval: DuckDB in Node and a simulated user. */
export function createEvalHost(
  options: Readonly<{ database: EvalDatabase; recorder: QuestionRecorder }>,
): DataAgentHost {
  const { database, recorder } = options;
  return {
    showQuery: async (request) => {
      return _showEvalQuery({ database, recorder, request });
    },
    readColumnValues: async (sql) => {
      const outcome = await runEvalSql(database, sql);
      return outcome.kind === "failed"
        ? { error: outcome.error }
        : outcome.result.rows.map((row) => {
            return String(row[0]);
          });
    },
    askUser: async (request) => {
      return _answerEvalCard({ recorder, request });
    },
    checkQuery: async (sql) => {
      return _checkEvalQuery({ database, sql });
    },
    addDashboardBlock: async (request) => {
      return _addEvalDashboardBlock({ database, recorder, request });
    },
    approveValuesForModel: async (request) => {
      const needsPrompt =
        request.values.length > 0 &&
        detectPii({ values: [...request.values] }).severity !== "clean";
      recorder.consentPrompts += needsPrompt ? 1 : 0;
      return true;
    },
  };
}

/** What the eval records when the agent could not build a chart. */
const CHART_NOT_BUILT_TEXT =
  "I couldn't build that chart. Its query kept failing.";

/** Inputs for converting a completed Pi reply into an `EvalAnswer`. */
export type ToEvalAnswerOptions = {
  reply: DataAgentReply;
  recorder: QuestionRecorder;
  startedAt: number;
  /** The agent that answered, and its message count before the question. */
  dataAgent: DataAgent;
  firstIndex: number;
};

/** What a finished answer produced, in the eval's shape. */
export function toEvalAnswer(
  options: Readonly<ToEvalAnswerOptions>,
): EvalAnswer {
  const { reply, recorder, startedAt, dataAgent, firstIndex } = options;
  const lastQuery = reply.state.lastQuery;
  return {
    finalSql: lastQuery?.sql,
    vizType: recorder.vizType,
    result: recorder.result,
    error: lastQuery
      ? recorder.error
      : recorder.dashboardWrites.length > 0
        ? undefined
        : "Answered in text without running a query",
    assistantText: [
      reply.failure === "chart_not_built" ? CHART_NOT_BUILT_TEXT : reply.text,
      ...describeUnreadLabelUse(reply.state),
    ].join("\n\n"),
    clarifications: reply.state.questions.map((record) => {
      return {
        kind: record.kind === "values" ? "discovery" : "fixed_options",
        question: record.question,
        answer: record.answer,
        isAutomatic: record.isAutomatic,
      };
    }),
    consentPrompts: recorder.consentPrompts,
    sharingPrompts: recorder.sharingPrompts,
    columnDescriptions: getColumnDescriptionsSince({ dataAgent, firstIndex }),
    dashboardWrites: [...recorder.dashboardWrites],
    valuesSentToModel: reply.state.valuesSentToModel,
    toolNames: toolNamesSince({ dataAgent, firstIndex }),
    usage: {
      calls: reply.usage.calls,
      promptTokens: reply.usage.inputTokens,
      cachedPromptTokens: reply.usage.cachedInputTokens,
      completionTokens: reply.usage.outputTokens,
      reasoningTokens: reply.usage.reasoningTokens,
      cost: reply.usage.cost,
    },
    latencyMs: performance.now() - startedAt,
  };
}

/** Usage of assistant messages recorded by `dataAgent` after `firstIndex`. */
export function usageSince(
  options: Readonly<{ dataAgent: DataAgent; firstIndex: number }>,
): EvalUsage {
  const { dataAgent, firstIndex } = options;
  const replies = dataAgent.agent.state.messages
    .slice(firstIndex)
    .filter((message): message is AssistantMessage => {
      return message.role === "assistant";
    });
  return replies.reduce<EvalUsage>((total, message) => {
    const usage = message.usage;
    return {
      calls: total.calls + 1,
      promptTokens:
        total.promptTokens + usage.input + usage.cacheRead + usage.cacheWrite,
      cachedPromptTokens: total.cachedPromptTokens + usage.cacheRead,
      completionTokens: total.completionTokens + usage.output,
      reasoningTokens: total.reasoningTokens + (usage.reasoning ?? 0),
      cost: total.cost + usage.cost.total,
    };
  }, EMPTY_EVAL_USAGE);
}

/** Inputs for recording a failed Pi model call as an `EvalAnswer`. */
export type ToFailedEvalAnswerOptions = {
  error: unknown;
  usage: EvalUsage;
  startedAt: number;
  toolNames: readonly string[];
};

/** A question whose model call failed, recorded as a miss. */
export function toFailedEvalAnswer(
  options: Readonly<ToFailedEvalAnswerOptions>,
): EvalAnswer {
  const { error, usage, startedAt, toolNames } = options;
  return {
    error: error instanceof Error ? error.message : String(error),
    assistantText: "",
    clarifications: [],
    consentPrompts: 0,
    valuesSentToModel: [],
    toolNames,
    usage,
    latencyMs: performance.now() - startedAt,
  };
}

/** The names of the tools the model called after message `firstIndex`. */
export function toolNamesSince(
  options: Readonly<{ dataAgent: DataAgent; firstIndex: number }>,
): readonly string[] {
  const { dataAgent, firstIndex } = options;
  return dataAgent.agent.state.messages
    .slice(firstIndex)
    .filter((message): message is AssistantMessage => {
      return message.role === "assistant";
    })
    .flatMap((message) => {
      return message.content.flatMap((block) => {
        return block.type === "toolCall" ? [block.name] : [];
      });
    });
}
