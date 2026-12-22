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
} from "@/lib/agent/dataAgent/offline/classifyOfflineMessage/classifyOfflineMessage";
import { findQuestionValues } from "@/lib/agent/dataAgent/offline/findQuestionValues/findQuestionValues";
import { profileOfflineDatasets } from "@/lib/agent/dataAgent/offline/profileOfflineDatasets/profileOfflineDatasets";
import type { TurnDashboardContext } from "$/agent/pageContext/getDashboardContextFromTurnBlocks/getDashboardContextFromTurnBlocks";
import type { DataAgentPriorUserTurn } from "@/lib/agent/dataAgent/createDataAgent/createDataAgent.types";
import type { OfflineMessageRoute } from "@/lib/agent/dataAgent/offline/classifyOfflineMessage/classifyOfflineMessage";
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

async function _routeQuestion({
  options,
  session,
  question,
  isMapRequest,
}: {
  options: Readonly<CreateOfflineDataAgentOptions>;
  session: OfflineSession;
  question: string;
  isMapRequest: boolean;
}): Promise<void> {
  if (isMapRequest) {
    session.route.current = "chat";
    session.previousMessage = question;
    return;
  }
  session.route.current = options.models.router
    ? await classifyOfflineMessage(options.llm, {
        modelId: options.models.router,
        message: question,
        previousMessage: session.previousMessage,
        datasetNames: options.datasets.map((dataset) => {
          return dataset.name;
        }),
      })
    : "data";
  session.previousMessage = question;
}

function _wasPriorHistoryInMapMode(options: {
  priorUserTurns: readonly DataAgentPriorUserTurn[];
  datasetNames: readonly string[];
}): boolean {
  let inMapMode = false;
  options.priorUserTurns.forEach((turn) => {
    if (isOfflineMapRequest(turn.text)) {
      inMapMode = true;
    } else if (inMapMode) {
      inMapMode = isOfflineMapFollowUp({
        message: turn.text,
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
  latestAllowDatasetMention?: boolean;
  previousUserText?: string;
  priorUserTurns?: readonly DataAgentPriorUserTurn[];
  datasetNames: readonly string[];
};

function _isMapTurn(options: IsMapTurnOptions): boolean {
  if (isOfflineMapRequest(options.question)) {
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
  latestAllowDatasetMention?: boolean;
  previousUserText?: string;
  priorUserTurns?: readonly DataAgentPriorUserTurn[];
};

async function _resolveTurnRouting(
  options: ResolveTurnRoutingOptions,
): Promise<{ isMapRequest: boolean; profiles: OfflineDatasetProfile[] }> {
  const {
    agentOptions,
    session,
    latestQuestion,
    latestAllowDatasetMention,
    previousUserText,
    priorUserTurns,
  } = options;
  const datasetNames = agentOptions.datasets.map((dataset) => {
    return dataset.name;
  });
  const isMapRequest = _isMapTurn({
    session,
    question: latestQuestion,
    latestAllowDatasetMention,
    previousUserText,
    priorUserTurns,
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
    isMapRequest,
  });
  const profiles = await session.profiles;
  return { isMapRequest, profiles };
}

type PrepareOfflineQuestionOptions = {
  agentOptions: Readonly<CreateOfflineDataAgentOptions>;
  session: OfflineSession;
  message: string;
  latestUserText?: string;
  latestAllowDatasetMention?: boolean;
  previousUserText?: string;
  priorUserTurns?: readonly DataAgentPriorUserTurn[];
};

/**
 * Classifies and prepares one offline turn using only `latestUserText` for
 * intent routing and value matching while keeping any prepended conversation
 * recap in the model prompt. Called by `createOfflineDataAgent`.
 */
export async function prepareOfflineQuestion(
  options: PrepareOfflineQuestionOptions,
): Promise<PreparedOfflineQuestion> {
  const { agentOptions, session } = options;
  const { blocks, message: fullQuestion } = splitAgentTurnText(options.message);
  const latestQuestion = (options.latestUserText ?? fullQuestion).trim();
  const { isMapRequest, profiles } = await _resolveTurnRouting({
    agentOptions,
    session,
    latestQuestion,
    latestAllowDatasetMention: options.latestAllowDatasetMention,
    previousUserText: options.previousUserText,
    priorUserTurns: options.priorUserTurns,
  });
  const { context, hasDashboardContext } = _readDashboardContext({
    session,
    blocks,
    question: latestQuestion,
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
