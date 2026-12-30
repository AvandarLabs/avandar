import {
  throwIfOfflineAborted,
  type OfflineSession,
} from "./offlineSessionHelpers";
import { replaceSystemPrompt } from "./offlineTranscriptHelpers";
import type { TurnDashboardContext } from "$/agent/pageContext/getDashboardContextFromTurnBlocks/getDashboardContextFromTurnBlocks";
import type {
  DataAgent,
  DataAgentReply,
} from "@/lib/agent/dataAgent/createDataAgent/createDataAgent";
import type { OfflineMessageRoute } from "@/lib/agent/dataAgent/offline/classifyOfflineMessage/classifyOfflineMessage";

/** What the offline agent hands its model for one question. */
export type PreparedQuestion = {
  systemPrompt: string;
  messageText: string;
  latestQuestion: string;
  route: OfflineMessageRoute;
  previousMessage: string;
  hasDashboardContext: boolean;
  isDashboardEditTurn: boolean;
  /** What the turn's blocks said, to remember once the agent has the turn. */
  dashboardContext: TurnDashboardContext;
};

/**
 * Sends a prepared question to the offline agent and returns its reply,
 * recording the turn's context on the session. An aborted ask restores the
 * prior session state. Called by `_askPrepared`.
 */
export async function askPreparedOfflineQuestion(options: {
  session: OfflineSession;
  dataAgent: DataAgent;
  prepared: PreparedQuestion;
  signal?: AbortSignal;
}): Promise<DataAgentReply> {
  const { session, dataAgent, prepared, signal } = options;
  throwIfOfflineAborted(signal);
  const before = {
    route: session.route.current,
    previousMessage: session.previousMessage,
    hasDashboardContext: session.hasDashboardContext,
    isDashboardEditTurn: session.isDashboardEditTurn,
    dashboardContext: session.dashboardContext,
  };
  replaceSystemPrompt({
    agent: dataAgent.agent,
    systemPrompt: prepared.systemPrompt,
  });
  session.route.current = prepared.route;
  session.previousMessage = prepared.previousMessage;
  session.hasDashboardContext = prepared.hasDashboardContext;
  session.isDashboardEditTurn = prepared.isDashboardEditTurn;
  session.dashboardContext = prepared.dashboardContext;
  try {
    const reply = await dataAgent.ask(prepared.messageText, {
      signal,
      latestQuestion: prepared.latestQuestion,
    });
    throwIfOfflineAborted(signal);
    return reply;
  } finally {
    if (signal?.aborted) {
      session.route.current = before.route;
      session.previousMessage = before.previousMessage;
      session.hasDashboardContext = before.hasDashboardContext;
      session.isDashboardEditTurn = before.isDashboardEditTurn;
      session.dashboardContext = before.dashboardContext;
    }
  }
}
