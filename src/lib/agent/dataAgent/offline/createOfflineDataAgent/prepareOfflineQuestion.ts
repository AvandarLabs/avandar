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

function _isMapTurn(options: {
  session: OfflineSession;
  question: string;
  previousUserText?: string;
  datasetNames: readonly string[];
}): boolean {
  if (isOfflineMapRequest(options.question)) {
    return true;
  }
  const previousWasMap = options.session.hasProcessedTurn
    ? options.session.wasPreviousTurnMapRequest
    : Boolean(
        options.previousUserText &&
        isOfflineMapRequest(options.previousUserText),
      );
  return (
    previousWasMap &&
    isOfflineMapFollowUp({
      message: options.question,
      datasetNames: options.datasetNames,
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

async function _resolveTurnRouting(options: {
  agentOptions: Readonly<CreateOfflineDataAgentOptions>;
  session: OfflineSession;
  latestQuestion: string;
  previousUserText?: string;
}): Promise<{ isMapRequest: boolean; profiles: OfflineDatasetProfile[] }> {
  const { agentOptions, session, latestQuestion, previousUserText } = options;
  const datasetNames = agentOptions.datasets.map((dataset) => {
    return dataset.name;
  });
  const isMapRequest = _isMapTurn({
    session,
    question: latestQuestion,
    previousUserText,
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
  previousUserText?: string;
};

/**
 * Classifies and prepares one offline turn using only `latestUserText` for
 * intent routing and value matching while keeping any prepended conversation
 * recap in the model prompt. Called by `createOfflineDataAgent`.
 */
export async function prepareOfflineQuestion(
  options: PrepareOfflineQuestionOptions,
): Promise<PreparedOfflineQuestion> {
  const { agentOptions, session, message, latestUserText, previousUserText } =
    options;
  const { blocks, message: fullQuestion } = splitAgentTurnText(message);
  const latestQuestion = (latestUserText ?? fullQuestion).trim();
  const { isMapRequest, profiles } = await _resolveTurnRouting({
    agentOptions,
    session,
    latestQuestion,
    previousUserText,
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
