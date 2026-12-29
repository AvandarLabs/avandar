import {
  contentText,
  getSystemMessageText,
  renderSystemMessageUpdate,
} from "@earendil-works/pi-ai";
import {
  buildLocalActionInstructions,
  formatLocalAction,
} from "@/lib/agent/localModels/createLocalModelStreamFn/localActionFormat";
import type { LocalLlmMessage } from "@/lib/agent/localModels/LocalLlm";
import type {
  AssistantMessage,
  Message,
  SystemMessage,
  Tool,
  TranscriptContext,
} from "@earendil-works/pi-ai";
import { propEq } from "@avandar/utils";

/** The tools available at the end of the transcript, in the order added. */
export function getActiveTools(context: TranscriptContext): Tool[] {
  const toolsByName = new Map<string, Tool>();
  context.messages.forEach((message) => {
    if (message.role !== "system") {
      return;
    }
    (message.toolsAdded ?? []).forEach((tool) => {
      toolsByName.set(tool.name, tool);
    });
    (message.toolsRemoved ?? []).forEach((removed) => {
      toolsByName.delete(removed.name);
    });
  });
  return [...toolsByName.values()];
}

/**
 * What the model wrote for each of its tool calls, by call id. Replaying the
 * exact text lets WebLLM see the history as its own and reuse its cached
 * prompt instead of reading the whole conversation again.
 */
export type LocalRawOutputs = ReadonlyMap<string, string>;

function _formatAssistant({
  message,
  rawOutputs,
}: {
  message: AssistantMessage;
  rawOutputs: LocalRawOutputs;
}): string {
  const toolCall = message.content.find(propEq("type", "toolCall"));
  const rawOutput =
    toolCall?.type === "toolCall" ? rawOutputs.get(toolCall.id) : undefined;
  if (rawOutput !== undefined) {
    return rawOutput;
  }
  if (toolCall?.type === "toolCall") {
    return formatLocalAction({
      kind: "tool",
      name: toolCall.name,
      args: toolCall.arguments,
    });
  }
  const text = message.content
    .flatMap((block) => {
      return block.type === "text" ? [block.text] : [];
    })
    .join("\n");
  return formatLocalAction({ kind: "reply", text });
}

/**
 * A system message after the leading one. Chat templates for small models
 * accept one system message, so an update with text reaches the model as a
 * user message. A tool-only update has no text: the model already learns
 * the current tools from the instructions and the action schema, so an empty
 * user message would only be noise in its conversation.
 */
function _toLocalSystemUpdate({
  message,
  isLeadingSystem,
}: {
  message: SystemMessage;
  isLeadingSystem: boolean;
}): LocalLlmMessage | undefined {
  const content = isLeadingSystem ? "" : renderSystemMessageUpdate(message);
  return content === "" ? undefined : { role: "user", content };
}

function _toLocalMessage({
  message,
  isLeadingSystem,
  rawOutputs,
}: {
  message: Message;
  isLeadingSystem: boolean;
  rawOutputs: LocalRawOutputs;
}): LocalLlmMessage | undefined {
  switch (message.role) {
    case "system":
      return _toLocalSystemUpdate({ message, isLeadingSystem });
    case "user":
      return { role: "user", content: contentText(message.content) };
    case "assistant":
      return {
        role: "assistant",
        content: _formatAssistant({ message, rawOutputs }),
      };
    case "toolResult":
      return {
        role: "user",
        content: `Result of ${message.toolName}:\n${contentText(message.content)}`,
      };
  }
}

/**
 * Turns Pi's transcript into plain chat messages for a local model: one
 * system message (the prompt, then the reply format and tool list), then the
 * conversation, with tool calls written as JSON actions and tool results as
 * user messages.
 */
export function toLocalLlmMessages(
  context: TranscriptContext,
  rawOutputs: LocalRawOutputs = new Map(),
): LocalLlmMessage[] {
  const leading = context.messages[0];
  const systemText =
    leading?.role === "system"
      ? getSystemMessageText(leading as SystemMessage)
      : "";
  const instructions = buildLocalActionInstructions(getActiveTools(context));
  const conversation = context.messages.flatMap((message, index) => {
    const localMessage = _toLocalMessage({
      message,
      isLeadingSystem: index === 0,
      rawOutputs,
    });
    return localMessage ? [localMessage] : [];
  });
  return [
    { role: "system", content: `${systemText}\n\n${instructions}`.trim() },
    ...conversation,
  ];
}
