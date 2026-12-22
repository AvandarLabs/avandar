import type { Agent } from "@earendil-works/pi-agent-core";
import type { TranscriptContext } from "@earendil-works/pi-ai";

/** True once a tool has answered since the user's latest message. */
export function hasToolResultSinceUser(context: TranscriptContext): boolean {
  const latestRelevant = context.messages.findLast((message) => {
    return message?.role === "toolResult" || message?.role === "user";
  });
  return latestRelevant?.role === "toolResult";
}

/**
 * Swaps the prompt in the transcript's leading system message. Local models
 * have no prompt cache to keep warm, so each question gets its own prompt
 * (with that question's values) instead of an appended update.
 */
export function replaceSystemPrompt({
  agent,
  systemPrompt,
}: {
  agent: Agent;
  systemPrompt: string;
}): void {
  const [leading, ...rest] = agent.state.messages;
  if (leading?.role !== "system") {
    return;
  }
  agent.state.messages = [{ ...leading, content: systemPrompt }, ...rest];
}

