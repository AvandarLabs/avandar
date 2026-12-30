import { prop } from "@avandar/utils";
import { splitAgentTurnText } from "$/agent/pageContext/buildAgentTurnText";
import { getDashboardContextFromTurnBlocks } from "$/agent/pageContext/getDashboardContextFromTurnBlocks/getDashboardContextFromTurnBlocks";
import {
  buildOfflineDataAgentSystemPrompt,
  buildOfflineQuestionMessage,
} from "@/lib/agent/dataAgent/offline/buildOfflineDataAgentSystemPrompt/buildOfflineDataAgentSystemPrompt";
import {
  getLatestQuestionFromPrompt,
  isDashboardEditRequest,
  isNonMapDashboardEdit,
  isOfflineMapFollowUp,
  isOfflineMapRequest,
  namesDashboard,
  stripKnownDatasetMentions,
} from "@/lib/agent/dataAgent/offline/classifyOfflineMessageHelpers/classifyOfflineMessageHelpers";
import {
  getOfflineRouteFromQuestion,
  loadOfflineProfilesIfNeeded,
  throwIfOfflineAborted,
} from "@/lib/agent/dataAgent/offline/createOfflineDataAgent/offlineSessionHelpers";
import { findQuestionValues } from "@/lib/agent/dataAgent/offline/findQuestionValues/findQuestionValues";
import type { TurnDashboardContext } from "$/agent/pageContext/getDashboardContextFromTurnBlocks/getDashboardContextFromTurnBlocks";
import type {
  DataAgentAskOptions,
  DataAgentPriorUserTurn,
} from "@/lib/agent/dataAgent/createDataAgent/createDataAgent.types";
import type { OfflineMessageRoute } from "@/lib/agent/dataAgent/offline/classifyOfflineMessageHelpers/classifyOfflineMessageHelpers";
import type { CreateOfflineDataAgentOptions } from "@/lib/agent/dataAgent/offline/createOfflineDataAgent/createOfflineDataAgent";
import type {
  OfflineSession,
  OfflineTurnState,
} from "@/lib/agent/dataAgent/offline/createOfflineDataAgent/offlineSessionHelpers";
import type { OfflineDatasetProfile } from "@/lib/agent/dataAgent/offline/profileOfflineDatasets/profileOfflineDatasets";

/** What the offline agent hands its model for one question. */
export type PreparedOfflineQuestion = {
  systemPrompt: string;
  messageText: string;
  /** The user's latest message, without any conversation recap. */
  latestQuestion: string;
  /** What to remember about the turn once the model has its text. */
  turn: OfflineTurnState;
};

/** Puts the turn's leading blocks back in front of the model's text. */
function _withBlocks({
  blocks,
  text,
}: {
  blocks: string;
  text: string;
}): string {
  return blocks ? `${blocks}\n\n${text}` : text;
}

/**
 * What a turn's blocks say about the page and the tray, read against what the
 * model last heard, and whether that makes the turn one that can be about a
 * dashboard. A plain question on a Data Explorer page, with its page block, is
 * not.
 */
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
    session.turn.dashboardContext,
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
    if (isNonMapDashboardEdit(turn.text)) {
      inMapMode = false;
    } else if (isOfflineMapRequest(intentText)) {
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
  askOptions: DataAgentAskOptions;
  datasetNames: readonly string[];
};

function _isMapTurn(options: IsMapTurnOptions): boolean {
  if (isOfflineMapRequest(options.intentText)) {
    return true;
  }
  const { askOptions, session } = options;
  const priorTurns =
    askOptions.priorUserTurns ??
    (askOptions.previousUserText
      ? [{ text: askOptions.previousUserText }]
      : []);
  const previousWasMap = session.turn.hasProcessedTurn
    ? session.turn.isMapRequest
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
      allowDatasetMention: askOptions.latestAllowDatasetMention,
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

type TurnIntent = {
  intentText: string;
  context: TurnDashboardContext;
  hasDashboardContext: boolean;
  isDashboardEditTurn: boolean;
  isMapRequest: boolean;
};

type PrepareOfflineQuestionOptions = {
  agentOptions: Readonly<CreateOfflineDataAgentOptions>;
  session: OfflineSession;
  message: string;
  askOptions?: DataAgentAskOptions;
  signal?: AbortSignal;
};

/**
 * What the user's latest message asks for, before any model call. Offline
 * chat can rename a dashboard and add blocks to it, so on a dashboard turn
 * those edits win over a map that the message only mentions.
 */
function _readTurnIntent(
  options: Readonly<{
    question: PrepareOfflineQuestionOptions;
    blocks: string;
    latestQuestion: string;
  }>,
): TurnIntent {
  const { question, blocks, latestQuestion } = options;
  const { agentOptions, session, askOptions = {} } = question;
  const datasetNames = agentOptions.datasets.map(prop("name"));
  const intentText = _intentTextOf({
    text: latestQuestion,
    intentText: askOptions.latestIntentText,
    datasetNames,
  });
  const { context, hasDashboardContext } = _readDashboardContext({
    session,
    blocks,
    question: intentText,
  });
  const isNonMapEdit =
    hasDashboardContext && isNonMapDashboardEdit(latestQuestion);
  const isMapRequest =
    !isNonMapEdit &&
    _isMapTurn({
      session,
      question: latestQuestion,
      intentText,
      askOptions,
      datasetNames,
    });
  return {
    intentText,
    context,
    hasDashboardContext,
    isDashboardEditTurn:
      hasDashboardContext &&
      !isMapRequest &&
      isDashboardEditRequest(latestQuestion),
    isMapRequest,
  };
}

/**
 * Routes the question while the datasets' profiles load, and returns both
 * once the turn may go on.
 */
async function _routeAndLoadProfiles(
  options: Readonly<{
    question: PrepareOfflineQuestionOptions;
    latestQuestion: string;
    intent: TurnIntent;
  }>,
): Promise<{ route: OfflineMessageRoute; profiles: OfflineDatasetProfile[] }> {
  const { latestQuestion, intent } = options;
  const { agentOptions, session, signal } = options.question;
  const profilesPromise = loadOfflineProfilesIfNeeded({
    options: agentOptions,
    session,
    signal,
  });
  void profilesPromise.catch(() => {
    // Observe rejection during routing. The original await retains the error.
  });
  const route = await getOfflineRouteFromQuestion({
    options: agentOptions,
    session,
    question: latestQuestion,
    intentText: intent.intentText,
    isDashboardEditTurn: intent.isDashboardEditTurn,
    isMapRequest: intent.isMapRequest,
    signal,
  });
  const profiles = await profilesPromise;
  throwIfOfflineAborted(signal);
  return { route, profiles };
}

function _buildTurnSystemPrompt(
  options: Readonly<{
    agentOptions: Readonly<CreateOfflineDataAgentOptions>;
    profiles: OfflineDatasetProfile[];
    intent: TurnIntent;
  }>,
): string {
  const { agentOptions, profiles, intent } = options;
  return buildOfflineDataAgentSystemPrompt({
    datasets: agentOptions.datasets,
    profiles,
    today: agentOptions.today,
    queryStyle: agentOptions.queryStyle,
    hasDashboardContext: intent.hasDashboardContext,
    isMapRequest: intent.isMapRequest,
    workspaceSlug: agentOptions.workspaceSlug,
  });
}

/**
 * Prepares one offline turn's prompt and routing inputs. It leaves the
 * session as it was, so a turn that stops or fails here is not remembered.
 * Called by `createOfflineDataAgent`.
 */
export async function prepareOfflineQuestion(
  options: Readonly<PrepareOfflineQuestionOptions>,
): Promise<PreparedOfflineQuestion> {
  const { agentOptions, message, askOptions, signal } = options;
  throwIfOfflineAborted(signal);
  const { blocks, message: fullQuestion } = splitAgentTurnText(message);
  const latestQuestion = (
    askOptions?.latestUserText ?? getLatestQuestionFromPrompt(fullQuestion)
  ).trim();
  const intent = _readTurnIntent({
    question: options,
    blocks,
    latestQuestion,
  });
  const { route, profiles } = await _routeAndLoadProfiles({
    question: options,
    latestQuestion,
    intent,
  });
  const messageText = await _buildTurnMessageText({
    agentOptions,
    profiles,
    blocks,
    fullQuestion,
    latestQuestion,
    isPlainReply: route === "chat",
  });
  throwIfOfflineAborted(signal);
  return {
    systemPrompt: _buildTurnSystemPrompt({ agentOptions, profiles, intent }),
    messageText,
    latestQuestion,
    turn: {
      hasDashboardContext: intent.hasDashboardContext,
      isDashboardEditTurn: intent.isDashboardEditTurn,
      isMapRequest: intent.isMapRequest,
      route,
      hasProcessedTurn: true,
      dashboardContext: intent.context,
      previousMessage: latestQuestion,
    },
  };
}
