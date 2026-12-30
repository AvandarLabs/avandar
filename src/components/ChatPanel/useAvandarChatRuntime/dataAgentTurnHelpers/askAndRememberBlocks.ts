import type { AgentContextBlocks } from "$/agent/mentions/buildAgentContextBlocks";
import type { DataAgentConversation } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentConversation.types";

type AskAndRememberBlocksOptions = {
  conversation: DataAgentConversation;
  blocks: AgentContextBlocks;
  text: string;
  signal?: AbortSignal;
  latestQuestion?: string;
};

async function _askAgent(options: {
  conversation: DataAgentConversation;
  text: string;
  signal?: AbortSignal;
  latestQuestion?: string;
}): Promise<Awaited<ReturnType<DataAgentConversation["dataAgent"]["ask"]>>> {
  const { conversation, text, signal, latestQuestion } = options;
  const askOptions =
    signal || latestQuestion !== undefined
      ? {
          ...(signal ? { signal } : {}),
          ...(latestQuestion !== undefined ? { latestQuestion } : {}),
        }
      : undefined;
  const ask = conversation.dataAgent.ask(text, askOptions);
  conversation.activeAsk = ask;
  try {
    return await ask;
  } finally {
    if (conversation.activeAsk === ask) {
      conversation.activeAsk = undefined;
    }
  }
}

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
 * records the user turn.
 */
export async function askAndRememberBlocks(
  options: Readonly<AskAndRememberBlocksOptions>,
): Promise<Awaited<ReturnType<typeof _askAgent>>> {
  const { conversation, blocks, text, signal, latestQuestion } = options;
  const transcriptLength = _countTranscriptMessages(conversation);
  try {
    const reply = await _askAgent({
      conversation,
      text,
      signal,
      latestQuestion,
    });
    if (!signal?.aborted) {
      _rememberBlocks({ conversation, blocks });
    }
    return reply;
  } catch (error) {
    if (
      !signal?.aborted &&
      _countTranscriptMessages(conversation) > transcriptLength
    ) {
      _rememberBlocks({ conversation, blocks });
    }
    throw error;
  }
}
