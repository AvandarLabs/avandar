import { omit } from "@avandar/utils";
import { createModels } from "@earendil-works/pi-ai/models";
import { openrouterProvider } from "@earendil-works/pi-ai/providers/openrouter";
import { ChatMentionToken } from "$/agent/mentions/ChatMentionToken";
import { buildAgentTurnText } from "$/agent/pageContext/buildAgentTurnText";
import { omitEmptyPageBlock } from "$/agent/pageContext/omitEmptyPageBlock/omitEmptyPageBlock";
import { createDataAgent } from "@/lib/agent/dataAgent/createDataAgent/createDataAgent";
import { createPlaceholderRestoringHost } from "@/lib/agent/dataAgent/pagePrivacy/createPlaceholderRestoringHost/createPlaceholderRestoringHost";
import { createSqlPlaceholderVault } from "@/lib/agent/dataAgent/pagePrivacy/SqlPlaceholderVault";
import { ExplorerPluginResultStore } from "@/lib/plugins/ExplorerPluginResultStore/ExplorerPluginResultStore";
import { COVID_DATASETS } from "../../covid/covidWorkspace";
import { addEvalUsage } from "../EvalHarness";
import { buildPiTurnInputs } from "./buildPiTurnInputs";
import { createEvalColumnSharing } from "./evalColumnSharingHelpers";
import {
  getEvalPluginAiTools,
  publishFitRegressionResult,
  runEvalPluginAiTool,
} from "./fitRegressionTooling";
import { PI_EVAL_CONFIGS } from "./piEvalConfigs";
import {
  createEvalHost,
  startQuestion,
  toEvalAnswer,
  toFailedEvalAnswer,
  toolNamesSince,
  usageSince,
} from "./piEvalHostHelpers";
import type { DataAgentDataset } from "$/agent/dataAgent/buildDataAgentSystemPrompt";
import type { AgentContextBlocks } from "$/agent/mentions/buildAgentContextBlocks";
import type { AgentPageContext } from "$/agent/pageContext/AgentPageContext";
import type { EvalQuestion } from "../../EvalQuestion";
import type { EvalDatabase } from "../../runtime/EvalDatabase";
import type { EvalAnswer, EvalConversation, EvalHarness } from "../EvalHarness";
import type { PiConversationPrivacy } from "./buildPiTurnInputs";
import type { PiEvalDefaultPage, PiEvalModelSpec } from "./piEvalConfigs";
import type { QuestionRecorder } from "./piEvalHostHelpers";
import type {
  DataAgent,
  DataAgentModelPolicy,
} from "@/lib/agent/dataAgent/createDataAgent/createDataAgent";
import type { DataAgentHost } from "@/lib/agent/dataAgent/DataAgentHost";
import type { SqlPlaceholderVault } from "@/lib/agent/dataAgent/pagePrivacy/SqlPlaceholderVault";
import type { StreamFn } from "@earendil-works/pi-agent-core";

function _createPolicy({
  models,
  specs,
}: {
  models: ReturnType<typeof createModels>;
  specs: Readonly<{ primary: PiEvalModelSpec; escalation?: PiEvalModelSpec }>;
}): DataAgentModelPolicy {
  const toChoice = (spec: PiEvalModelSpec) => {
    const model = models.getModel("openrouter", spec.id);
    if (!model) {
      throw new Error(`Pi has no OpenRouter model "${spec.id}"`);
    }
    return { model, thinkingLevel: spec.thinkingLevel };
  };
  return {
    primary: toChoice(specs.primary),
    escalation: specs.escalation ? toChoice(specs.escalation) : undefined,
  };
}

/**
 * Runs `ask` with the question's fit rows published as the Data Explorer's
 * result, when it has any, and clears them once it settles.
 */
async function _withFitRegressionResult<T>({
  question,
  ask,
}: {
  question: EvalQuestion;
  ask: () => Promise<T>;
}): Promise<T> {
  if (!question.fitRegression) {
    return ask();
  }
  publishFitRegressionResult(question.fitRegression);
  try {
    return await ask();
  } finally {
    ExplorerPluginResultStore.clear();
  }
}

/** What one eval conversation keeps between its questions. */
type PiConversationState = {
  dataAgent: DataAgent;
  recorder: QuestionRecorder;
  vault: SqlPlaceholderVault;
  privacy: PiConversationPrivacy;
  defaultPage?: PiEvalDefaultPage;
  /** The query and columns the default page's Data Explorer shows. */
  explorer?: AgentPageContext["explorer"];
  lastPageBlock?: string;
  lastAttachedBlock?: string;
  /**
   * Whether the last ask resolved, as the app records its last ask. Only a
   * Try again after a kept reply carries the Try again line.
   */
  isLastAskKept: boolean;
};

function _withDefaultPage({
  question,
  state,
}: {
  question: EvalQuestion;
  state: Readonly<PiConversationState>;
}): EvalQuestion {
  if (question.pageContext || state.defaultPage === undefined) {
    return question;
  }
  return {
    ...question,
    pageContext: {
      app: state.defaultPage,
      explorer: state.explorer ?? { resultColumns: [] },
    },
  };
}

function _readExplorerFromAnswer(
  answer: EvalAnswer,
): AgentPageContext["explorer"] {
  if (!answer.finalSql || !answer.result) {
    return undefined;
  }
  return {
    sql: answer.finalSql,
    resultColumns: answer.result.columns.map((column) => {
      return { name: column.name, dataType: column.type.toLowerCase() };
    }),
  };
}

function _getPageBlockToSend({
  state,
  blocks,
}: {
  state: Readonly<PiConversationState>;
  blocks: AgentContextBlocks;
}): string | undefined {
  return state.privacy === "device"
    ? omitEmptyPageBlock({
        pageBlock: blocks.pageBlock,
        previousPageBlock: state.lastPageBlock,
      })
    : blocks.pageBlock;
}

type PiAttempt = {
  isRetry: boolean;
  isFirstCardDeferred: boolean;
};

const ONLY_ATTEMPT: PiAttempt = { isRetry: false, isFirstCardDeferred: false };

function _buildPiFailedAnswer(
  options: Readonly<{
    dataAgent: DataAgent;
    firstIndex: number;
    startedAt: number;
    error: unknown;
  }>,
): EvalAnswer {
  const { dataAgent, firstIndex, startedAt, error } = options;
  return toFailedEvalAnswer({
    error,
    usage: usageSince({ dataAgent, firstIndex }),
    startedAt,
    toolNames: toolNamesSince({ dataAgent, firstIndex }),
  });
}

/** Asks one question in the conversation and records how it went. */
async function _askPiQuestion({
  state,
  question,
  attempt = ONLY_ATTEMPT,
}: {
  state: PiConversationState;
  question: EvalQuestion;
  attempt?: Readonly<PiAttempt>;
}): Promise<EvalAnswer> {
  const { dataAgent, recorder } = state;
  const shown = _withDefaultPage({ question, state });
  Object.assign(recorder, startQuestion(shown));
  recorder.isNextCardDeferred = attempt.isFirstCardDeferred;
  const firstIndex = dataAgent.agent.state.messages.length;
  const start = { dataAgent, firstIndex, startedAt: performance.now() };
  const inputs = buildPiTurnInputs({
    question: shown,
    vault: state.vault,
    privacy: state.privacy,
  });
  const pageBlock = _getPageBlockToSend({ state, blocks: inputs.blocks });
  try {
    const reply = await dataAgent.ask({
      message: buildAgentTurnText({
        message: ChatMentionToken.toModelText(shown.prompt, inputs.nameOf),
        pageBlock,
        previousPageBlock: state.lastPageBlock,
        attachedBlock: inputs.blocks.attachedBlock,
        previousAttachedBlock: state.lastAttachedBlock,
        mentionedBlock: inputs.blocks.mentionedBlock,
        isRetry: attempt.isRetry && state.privacy === "hosted",
      }),
    });
    state.isLastAskKept = true;
    state.lastPageBlock = pageBlock ?? state.lastPageBlock;
    state.lastAttachedBlock = inputs.blocks.attachedBlock;
    const answer = toEvalAnswer({ reply, recorder, ...start });
    state.explorer = _readExplorerFromAnswer(answer) ?? state.explorer;
    return answer;
  } catch (error) {
    state.isLastAskKept = false;
    return _buildPiFailedAnswer({ ...start, error });
  }
}

async function _askPiTryAgain({
  state,
  question,
}: {
  state: PiConversationState;
  question: EvalQuestion;
}): Promise<EvalAnswer> {
  const firstAttempt = await _askPiQuestion({
    state,
    question,
    attempt: {
      isRetry: false,
      isFirstCardDeferred: question.tryAgain?.isFirstCardUnanswered === true,
    },
  });
  const secondAttempt = await _askPiQuestion({
    state,
    question,
    attempt: {
      isRetry: state.isLastAskKept,
      isFirstCardDeferred: false,
    },
  });
  return {
    ...secondAttempt,
    usage: addEvalUsage(firstAttempt.usage, secondAttempt.usage),
    firstAttempt: omit(firstAttempt, ["result", "firstAttempt"]),
  };
}

/**
 * One eval conversation with a data agent built by `createAgent` over a host
 * backed by DuckDB and the simulated user. Like the browser, it keeps one
 * placeholder vault per conversation and restores placeholders before SQL
 * runs. A question whose model call fails comes back as an answer with that
 * error, not a rejection.
 */
export function createPiConversation(
  options: Readonly<{
    database: EvalDatabase;
    createAgent: (host: DataAgentHost) => DataAgent;
    /**
     * `device` builds blocks as the app's offline turn does: real names,
     * nothing redacted, three charts of SQL. Defaults to `hosted`.
     */
    privacy?: PiConversationPrivacy;
    /**
     * The page on screen for every question that sets none, so a question
     * with no page of its own is sent the page block the app always sends.
     * Unset sends a question that sets no page no page block.
     */
    defaultPage?: PiEvalDefaultPage;
  }>,
): EvalConversation {
  const recorder: QuestionRecorder = startQuestion(undefined);
  const { database, privacy = "hosted" } = options;
  const vault = createSqlPlaceholderVault();
  const state: PiConversationState = {
    recorder,
    vault,
    privacy,
    defaultPage: options.defaultPage,
    isLastAskKept: false,
    dataAgent: options.createAgent(
      createPlaceholderRestoringHost(
        {
          ...createEvalHost({ database, recorder }),
          // The offline agent never describes columns.
          ...(privacy === "hosted"
            ? createEvalColumnSharing({ database, recorder })
            : {}),
        },
        vault,
      ),
    ),
  };
  return {
    ask: (question) => {
      return _withFitRegressionResult({
        question,
        ask: () => {
          return question.tryAgain
            ? _askPiTryAgain({ state, question })
            : _askPiQuestion({ state, question });
        },
      });
    },
  };
}

function _parseModelSpec(text: string): PiEvalModelSpec {
  const [id, thinkingLevel] = text.split("@");
  return {
    id: id!,
    thinkingLevel: (thinkingLevel ?? "off") as PiEvalModelSpec["thinkingLevel"],
  };
}

type CreatePiHarnessOptions = {
  openRouterApiKey: string;
  database: EvalDatabase;
  configName: string;
  model: string;
  datasets?: readonly DataAgentDataset[];
  defaultPage?: PiEvalDefaultPage;
};

function _resolveHarnessPolicyAndLabel({
  models,
  options,
}: {
  models: ReturnType<typeof createModels>;
  options: Readonly<Pick<CreatePiHarnessOptions, "configName" | "model">>;
}): { policy: DataAgentModelPolicy; label: string } {
  const isSingle =
    options.configName === "single" || options.configName === "default";
  const specs = isSingle
    ? { primary: _parseModelSpec(options.model) }
    : PI_EVAL_CONFIGS[options.configName];
  if (!specs) {
    throw new Error(`Unknown Pi eval config "${options.configName}"`);
  }
  return {
    policy: _createPolicy({ models, specs }),
    label: isSingle ? `pi:${options.model}` : `pi:${options.configName}`,
  };
}

/**
 * Creates the Pi-based harness: the browser data agent from
 * `src/lib/agent/dataAgent`, calling OpenRouter directly, with a host backed
 * by DuckDB and the simulated user.
 */
export function createPiHarness(
  options: Readonly<CreatePiHarnessOptions>,
): EvalHarness {
  const models = createModels();
  models.setProvider(openrouterProvider());
  const { policy, label } = _resolveHarnessPolicyAndLabel({ models, options });
  const streamFn: StreamFn = (model, context, streamOptions) => {
    return models.streamSimple(model, context, {
      ...streamOptions,
      apiKey: options.openRouterApiKey,
    });
  };
  return {
    label,
    startConversation: () => {
      return createPiConversation({
        database: options.database,
        defaultPage: options.defaultPage,
        createAgent: (host) => {
          return createDataAgent({
            datasets: options.datasets ?? COVID_DATASETS,
            host,
            policy,
            streamFn,
            today: new Date().toISOString().slice(0, 10),
            sessionId: crypto.randomUUID(),
            getPluginAiTools: getEvalPluginAiTools,
            runPluginAiTool: runEvalPluginAiTool,
          });
        },
      });
    },
    close: async () => {},
  };
}
