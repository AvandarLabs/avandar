import {
  throwIfOfflineAborted,
  type OfflineSession,
} from "./offlineSessionHelpers";
import { replaceSystemPrompt } from "./offlineTranscriptHelpers";
import type {
  DataAgent,
  DataAgentReply,
} from "@/lib/agent/dataAgent/createDataAgent/createDataAgent";
import type { PreparedOfflineQuestion } from "@/lib/agent/dataAgent/offline/createOfflineDataAgent/prepareOfflineQuestion";

type AskPreparedOfflineQuestionOptions = {
  session: OfflineSession;
  dataAgent: DataAgent;
  prepared: PreparedOfflineQuestion;
  signal?: AbortSignal;
  onQuestionSent?: () => void;
};

/**
 * Sends a prepared question to the offline agent and returns its reply,
 * recording the turn's context on the session. An aborted ask restores the
 * prior session state. Called by `_askPrepared`.
 */
export async function askPreparedOfflineQuestion(
  options: AskPreparedOfflineQuestionOptions,
): Promise<DataAgentReply> {
  const { session, dataAgent, prepared, signal, onQuestionSent } = options;
  throwIfOfflineAborted(signal);
  const turnBefore = session.turn;
  replaceSystemPrompt({
    agent: dataAgent.agent,
    systemPrompt: prepared.systemPrompt,
  });
  session.turn = prepared.turn;
  try {
    const reply = await dataAgent.ask({
      message: prepared.messageText,
      askOptions: { latestUserText: prepared.latestQuestion },
      signal,
      onQuestionSent,
    });
    throwIfOfflineAborted(signal);
    return reply;
  } finally {
    if (signal?.aborted) {
      session.turn = turnBefore;
    }
  }
}
