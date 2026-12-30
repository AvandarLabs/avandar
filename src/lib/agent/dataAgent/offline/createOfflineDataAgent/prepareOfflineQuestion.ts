import { prop } from "@avandar/utils";
import { splitAgentTurnText } from "$/agent/pageContext/buildAgentTurnText";
import { getDashboardContextFromTurnBlocks } from "$/agent/pageContext/getDashboardContextFromTurnBlocks/getDashboardContextFromTurnBlocks";
import {
  buildOfflineDataAgentSystemPrompt,
  buildOfflineQuestionMessage,
} from "@/lib/agent/dataAgent/offline/buildOfflineDataAgentSystemPrompt/buildOfflineDataAgentSystemPrompt";
import {
  classifyOfflineMessage,
  isOfflineMapFollowUp,
  isOfflineMapRequest,
  namesDashboard,
  stripKnownDatasetMentions,
} from "@/lib/agent/dataAgent/offline/classifyOfflineMessageHelpers/classifyOfflineMessageHelpers";
import { findQuestionValues } from "@/lib/agent/dataAgent/offline/findQuestionValues/findQuestionValues";
import { profileOfflineDatasets } from "@/lib/agent/dataAgent/offline/profileOfflineDatasets/profileOfflineDatasets";
import type { TurnDashboardContext } from "$/agent/pageContext/getDashboardContextFromTurnBlocks/getDashboardContextFromTurnBlocks";
import type { DataAgentPriorUserTurn } from "@/lib/agent/dataAgent/createDataAgent/createDataAgent.types";
import type { OfflineMessageRoute } from "@/lib/agent/dataAgent/offline/classifyOfflineMessageHelpers/classifyOfflineMessageHelpers";
import type { CreateOfflineDataAgentOptions } from "@/lib/agent/dataAgent/offline/createOfflineDataAgent/createOfflineDataAgent";
import type { OfflineDatasetProfile } from "@/lib/agent/dataAgent/offline/profileOfflineDatasets/profileOfflineDatasets";

/** What the offline agent remembers between questions. */
export type OfflineSession = {
  route: { current: OfflineMessageRoute };
  hasDashboardContext: boolean;
  isMapRequest: boolean;
  hasProcessedTurn: boolean;
  wasPreviousTurnMapRequest: boolean;
  dashboardContext: TurnDashboardContext;
  profiles?: Promise<OfflineDatasetProfile[]>;
  previousMessage?: string;
};

/** What the offline agent hands its model for one question. */
export type PreparedOfflineQuestion = {
  systemPrompt: string;
  messageText: string;
  dashboardContext: TurnDashboardContext;
  isMapRequest: boolean;
};

function _withBlocks({
  blocks,
  text,
}: {
  blocks: string;
  text: string;
}): string {
  return blocks ? `${blocks}\n\n${text}` : text;
}

function _readDashboardContext({
  session,
  blocks,
  question,
}: {
  session: OfflineSession;
  blocks: string;
  question: string;
}): { context: TurnDashboardContext; hasDashboardContext: boolean } {
  const context = getDashboardContextFromTurnBlocks(
    blocks,
    session.dashboardContext,
  );
  return {
    context,
    hasDashboardContext:
      context.isPageDashboard ||
      context.isAttachedDashboard ||
      context.hasDashboardInTurn ||
      namesDashboard(question),
  };
}

type RouteQuestionOptions = {
  options: Readonly<CreateOfflineDataAgentOptions>;
  session: OfflineSession;
  question: string;
  intentText: string;
  isMapRequest: boolean;
};

async function _routeQuestion({
  options,
  session,
  question,
  intentText,
  isMapRequest,
}: RouteQuestionOptions): Promise<void> {
  if (isMapRequest) {
    session.route.current = "chat";
    session.previousMessage = question;
    return;
  }
  session.route.current = options.models.router
    ? await classifyOfflineMessage(options.llm, {
        modelId: options.models.router,
        message: question,
        intentText,
        previousMessage: session.previousMessage,
        datasetNames: options.datasets.map(prop("name")),
      })
    : "data";
  session.previousMessage = question;
}

function _intentTextOf(options: {
  text: string;
  intentText?: string;
  datasetNames: readonly string[];
}): string {
  return (
    options.intentText ??
    stripKnownDatasetMentions({
      text: options.text,
      datasetNames: options.datasetNames,
    })
  );
}

function _wasPriorHistoryInMapMode(options: {
  priorUserTurns: readonly DataAgentPriorUserTurn[];
  datasetNames: readonly string[];
}): boolean {
  let inMapMode = false;
  options.priorUserTurns.forEach((turn) => {
    const intentText = _intentTextOf({
      text: turn.text,
      intentText: turn.intentText,
      datasetNames: options.datasetNames,
    });
    if (isOfflineMapRequest(intentText)) {
      inMapMode = true;
    } else if (inMapMode) {
      inMapMode = isOfflineMapFollowUp({
        message: turn.text,
        intentText,
        datasetNames: options.datasetNames,
        allowDatasetMention: turn.allowDatasetMention,
      });
    }
  });
  return inMapMode;
}

type IsMapTurnOptions = {
  session: OfflineSession;
  question: string;
  intentText: string;
  latestAllowDatasetMention?: boolean;
  previousUserText?: string;
  priorUserTurns?: readonly DataAgentPriorUserTurn[];
  datasetNames: readonly string[];
};

function _isMapTurn(options: IsMapTurnOptions): boolean {
  if (isOfflineMapRequest(options.intentText)) {
    return true;
  }
  const priorTurns =
    options.priorUserTurns ??
    (options.previousUserText ? [{ text: options.previousUserText }] : []);
  const previousWasMap = options.session.hasProcessedTurn
    ? options.session.wasPreviousTurnMapRequest
    : _wasPriorHistoryInMapMode({
        priorUserTurns: priorTurns,
        datasetNames: options.datasetNames,
      });
  return (
    previousWasMap &&
    isOfflineMapFollowUp({
      message: options.question,
      intentText: options.intentText,
      datasetNames: options.datasetNames,
      allowDatasetMention: options.latestAllowDatasetMention,
    })
  );
}

type BuildTurnMessageTextOptions = {
  agentOptions: Readonly<CreateOfflineDataAgentOptions>;
  profiles: OfflineDatasetProfile[];
  blocks: string;
  fullQuestion: string;
  latestQuestion: string;
  isPlainReply: boolean;
};

async function _buildTurnMessageText(
  options: BuildTurnMessageTextOptions,
): Promise<string> {
  const { agentOptions, profiles, blocks, fullQuestion, latestQuestion } =
    options;
  if (options.isPlainReply) {
    return _withBlocks({ blocks, text: fullQuestion });
  }
  const matches = await findQuestionValues(agentOptions.host, {
    datasets: agentOptions.datasets,
    profiles,
    question: latestQuestion,
  });
  const questionMessage = buildOfflineQuestionMessage({
    question: fullQuestion,
    matches,
    datasets: agentOptions.datasets,
  });
  return _withBlocks({ blocks, text: questionMessage });
}

type ResolveTurnRoutingOptions = {
  agentOptions: Readonly<CreateOfflineDataAgentOptions>;
  session: OfflineSession;
  latestQuestion: string;
  latestIntentText?: string;
  latestAllowDatasetMention?: boolean;
  previousUserText?: string;
  priorUserTurns?: readonly DataAgentPriorUserTurn[];
};

async function _getTurnRoutingFromQuestion(
  options: ResolveTurnRoutingOptions,
): Promise<{
  isMapRequest: boolean;
  intentText: string;
  profiles: OfflineDatasetProfile[];
}> {
  const { agentOptions, session, latestQuestion } = options;
  const datasetNames = agentOptions.datasets.map(prop("name"));
  const intentText = _intentTextOf({
    text: latestQuestion,
    intentText: options.latestIntentText,
    datasetNames,
  });
  const isMapRequest = _isMapTurn({
    session,
    question: latestQuestion,
    intentText,
    latestAllowDatasetMention: options.latestAllowDatasetMention,
    previousUserText: options.previousUserText,
    priorUserTurns: options.priorUserTurns,
    datasetNames,
  });
  session.profiles ??= profileOfflineDatasets(
    agentOptions.host,
    agentOptions.datasets,
  );
  await _routeQuestion({
    options: agentOptions,
    session,
    question: latestQuestion,
    intentText,
    isMapRequest,
  });
  return { isMapRequest, intentText, profiles: await session.profiles };
}

type PrepareOfflineQuestionOptions = {
  agentOptions: Readonly<CreateOfflineDataAgentOptions>;
  session: OfflineSession;
  message: string;
  latestUserText?: string;
  latestIntentText?: string;
  latestAllowDatasetMention?: boolean;
  previousUserText?: string;
  priorUserTurns?: readonly DataAgentPriorUserTurn[];
  languageInstruction?: string;
};

/**
 * Prepares one offline turn's prompt and routing inputs. Called by
 * `createOfflineDataAgent`.
 */
export async function prepareOfflineQuestion(
  options: Readonly<PrepareOfflineQuestionOptions>,
): Promise<PreparedOfflineQuestion> {
  const { agentOptions, session } = options;
  const { blocks, message: fullQuestion } = splitAgentTurnText(options.message);
  const latestQuestion = (options.latestUserText ?? fullQuestion).trim();
  const { isMapRequest, intentText, profiles } =
    await _getTurnRoutingFromQuestion({
      agentOptions,
      session,
      latestQuestion,
      latestIntentText: options.latestIntentText,
      latestAllowDatasetMention: options.latestAllowDatasetMention,
      previousUserText: options.previousUserText,
      priorUserTurns: options.priorUserTurns,
    });
  const { context, hasDashboardContext } = _readDashboardContext({
    session,
    blocks,
    question: intentText,
  });
  session.hasDashboardContext = hasDashboardContext;
  session.isMapRequest = isMapRequest;
  const systemPrompt = buildOfflineDataAgentSystemPrompt({
    datasets: agentOptions.datasets,
    profiles,
    today: agentOptions.today,
    queryStyle: agentOptions.queryStyle,
    hasDashboardContext,
    isMapRequest,
    workspaceSlug: agentOptions.workspaceSlug,
    languageInstruction: options.languageInstruction,
  });
  const messageText = await _buildTurnMessageText({
    agentOptions,
    profiles,
    blocks,
    fullQuestion,
    latestQuestion,
    isPlainReply: session.route.current === "chat" || isMapRequest,
  });
  return { systemPrompt, messageText, dashboardContext: context, isMapRequest };
}
