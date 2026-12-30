import type { AgentContextBlocks } from "$/agent/mentions/buildAgentContextBlocks";
import type { DataAgentConversation } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentConversation.types";
import type { DataAgentAskOptions } from "@/lib/agent/dataAgent/createDataAgent/createDataAgent.types";

type AskAndRememberBlocksOptions = {
  conversation: DataAgentConversation;
  blocks: AgentContextBlocks;
  text: string;
  askOptions?: DataAgentAskOptions;
  signal: AbortSignal;
  onQuestionSent?: () => void;
};

function _rememberBlocks(
  options: Readonly<{
    conversation: DataAgentConversation;
    blocks: AgentContextBlocks;
  }>,
): void {
  const { conversation, blocks } = options;
  conversation.lastPageBlock = blocks.pageBlock ?? conversation.lastPageBlock;
  conversation.lastAttachedBlock = blocks.attachedBlock;
}

function _countTranscriptMessages(conversation: DataAgentConversation): number {
  return conversation.dataAgent.agent.state.messages.length;
}

/**
 * Asks the agent and remembers the blocks it was sent once the transcript
 * holds the user turn. A stopped ask leaves the transcript, so its blocks
 * are not remembered and the next turn sends them in full.
 */
export async function askAndRememberBlocks(
  options: Readonly<AskAndRememberBlocksOptions>,
): Promise<Awaited<ReturnType<DataAgentConversation["dataAgent"]["ask"]>>> {
  const { conversation, blocks, text, askOptions, signal, onQuestionSent } =
    options;
  const transcriptLength = _countTranscriptMessages(conversation);
  let isAnswered = false;
  try {
    const reply = await conversation.dataAgent.ask({
      message: text,
      askOptions,
      signal,
      onQuestionSent,
    });
    isAnswered = !signal.aborted;
    return reply;
  } finally {
    if (
      isAnswered ||
      _countTranscriptMessages(conversation) > transcriptLength
    ) {
      _rememberBlocks({ conversation, blocks });
    }
  }
}
