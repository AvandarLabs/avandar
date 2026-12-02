import type {
  AssistantMessageEvent,
  ProxyAssistantMessageEvent,
} from "@sbfn/chat/PostAgentStream/agentStreamTypes.ts";

function _toContentEndEvent(
  event: Extract<AssistantMessageEvent, { type: "text_end" | "thinking_end" }>,
): ProxyAssistantMessageEvent {
  const block = event.partial.content[event.contentIndex];
  const signature =
    block?.type === "text"
      ? block.textSignature
      : block?.type === "thinking"
        ? block.thinkingSignature
        : undefined;
  return {
    type: event.type,
    contentIndex: event.contentIndex,
    contentSignature: signature,
  };
}

function _toToolcallStartEvent(
  event: Extract<AssistantMessageEvent, { type: "toolcall_start" }>,
): ProxyAssistantMessageEvent | undefined {
  const block = event.partial.content[event.contentIndex];
  return block?.type === "toolCall"
    ? {
        type: "toolcall_start",
        contentIndex: event.contentIndex,
        id: block.id,
        toolName: block.name,
      }
    : undefined;
}

function _toDoneEvent(
  event: Extract<AssistantMessageEvent, { type: "done" }>,
): ProxyAssistantMessageEvent {
  // The proxy never asks for a deferred response, so a deferred stop
  // would leave the client waiting on a result it cannot fetch.
  if (event.reason === "deferred") {
    return {
      type: "error",
      reason: "error",
      errorMessage: "The model deferred its response",
      usage: event.message.usage,
    };
  }
  return {
    type: "done",
    reason: event.reason,
    usage: event.message.usage,
    providerThinkingLevel: event.message.providerThinkingLevel,
  };
}

/**
 * Converts one model stream event into the event Pi's `streamProxy` client
 * reads. The partial message is dropped (the client rebuilds it), so each
 * event carries only what changed.
 */
export function toProxyEvent(
  event: AssistantMessageEvent,
): ProxyAssistantMessageEvent | undefined {
  switch (event.type) {
    case "start":
      return { type: "start" };
    case "text_start":
    case "thinking_start":
      return { type: event.type, contentIndex: event.contentIndex };
    case "text_delta":
    case "thinking_delta":
    case "toolcall_delta":
      return {
        type: event.type,
        contentIndex: event.contentIndex,
        delta: event.delta,
      };
    case "text_end":
    case "thinking_end":
      return _toContentEndEvent(event);
    case "toolcall_start":
      return _toToolcallStartEvent(event);
    case "toolcall_end":
      return {
        type: "toolcall_end",
        contentIndex: event.contentIndex,
        toolCall: event.toolCall,
      };
    case "done":
      return _toDoneEvent(event);
    case "error":
      return {
        type: "error",
        reason: event.reason,
        errorMessage: event.error.errorMessage,
        usage: event.error.usage,
      };
    default:
      return undefined;
  }
}
