import type { Tool } from "@earendil-works/pi-ai";

/**
 * The action name a local model uses to answer in plain text instead of
 * calling a tool.
 */
export const LOCAL_REPLY_ACTION = "reply";

/**
 * One step a local model chose: a tool call, a plain reply, or a tool call
 * whose arguments could not be read (it ran out of tokens or repeated
 * itself), which goes back to the model as a failed call.
 */
export type LocalAction =
  | { kind: "tool"; name: string; args: Record<string, unknown> }
  | { kind: "broken_tool"; name: string; text: string }
  | { kind: "reply"; text: string };

type JsonSchemaProperty = {
  type?: string;
  description?: string;
  enum?: readonly string[];
};

/**
 * The JSON Schema for one step: `{"action": "<tool>", "args": {...}}` for
 * each tool, or `{"action": "reply", "text": "..."}` unless a reply is not
 * allowed yet. Local models decode under this schema, so their output is
 * always one valid action.
 */
export function buildLocalActionSchema(
  tools: readonly Tool[],
  options: Readonly<{ isReplyAllowed?: boolean }> = {},
): object {
  const toolOptions = tools.map((tool) => {
    return {
      type: "object",
      properties: {
        action: { type: "string", enum: [tool.name] },
        args: tool.parameters,
      },
      required: ["action", "args"],
      additionalProperties: false,
    };
  });
  const replyOption = {
    type: "object",
    properties: {
      action: { type: "string", enum: [LOCAL_REPLY_ACTION] },
      text: { type: "string" },
    },
    required: ["action", "text"],
    additionalProperties: false,
  };
  const isReplyAllowed = options.isReplyAllowed ?? true;
  return {
    anyOf: isReplyAllowed ? [...toolOptions, replyOption] : toolOptions,
  };
}

function _describeArgument({
  name,
  property,
  isRequired,
}: {
  name: string;
  property: JsonSchemaProperty;
  isRequired: boolean;
}): string {
  const kind = property.enum
    ? `one of ${property.enum.join(", ")}`
    : (property.type ?? "value");
  const optional = isRequired ? "" : ", optional";
  const description = property.description ? `: ${property.description}` : "";
  return `    ${name} (${kind}${optional})${description}`;
}

function _describeTool(tool: Tool): string {
  const parameters = tool.parameters as {
    properties?: Record<string, JsonSchemaProperty>;
    required?: readonly string[];
  };
  const argumentLines = Object.entries(parameters.properties ?? {}).map(
    ([name, property]) => {
      return _describeArgument({
        name,
        property,
        isRequired: parameters.required?.includes(name) ?? false,
      });
    },
  );
  return [`- ${tool.name}: ${tool.description}`, ...argumentLines].join("\n");
}

/** Instructions that teach a local model the one-action reply format. */
export function buildLocalActionInstructions(tools: readonly Tool[]): string {
  return `REPLY FORMAT
Reply with exactly one JSON object and nothing else.
- To use a tool: {"action": "<tool name>", "args": {...}}
- To answer in words: {"action": "${LOCAL_REPLY_ACTION}", "text": "..."}

TOOL LIST
${tools.map(_describeTool).join("\n")}`;
}

/** Writes an action the way the model would have, for the chat history. */
export function formatLocalAction(
  action: Exclude<LocalAction, { kind: "broken_tool" }>,
): string {
  return action.kind === "tool"
    ? JSON.stringify({ action: action.name, args: action.args })
    : JSON.stringify({ action: LOCAL_REPLY_ACTION, text: action.text });
}

function _isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Qwen3 writes a thinking block, empty with thinking off, before replying. */
const THINKING_BLOCK_PATTERN = /^\s*<think>[\s\S]*?<\/think>\s*/;

/**
 * Reads a local model's output. Anything that is not a known action, such
 * as prose from a runtime without constrained decoding, is a plain reply.
 */
/**
 * Closes strings, arrays, and objects a model left open at the end of its
 * output. Some small models stop one brace short.
 */
export function closeOpenJson(text: string): string {
  const closers: string[] = [];
  let isInString = false;
  /* oxlint-disable-next-line avandar/require-imperative-reason --
     Character scan that skips the character after an escape */
  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (isInString) {
      if (character === "\\") {
        index += 1;
      } else if (character === '"') {
        isInString = false;
      }
    } else if (character === '"') {
      isInString = true;
    } else if (character === "{" || character === "[") {
      closers.push(character === "{" ? "}" : "]");
    } else if (character === "}" || character === "]") {
      closers.pop();
    }
  }
  return `${text}${isInString ? '"' : ""}${closers.reverse().join("")}`;
}

function _tryParseJson(candidate: string): unknown {
  try {
    return JSON.parse(candidate);
  } catch {
    return undefined;
  }
}

function _parseJson(text: string): unknown {
  const direct = _tryParseJson(text);
  return direct !== undefined
    ? direct
    : _tryParseJson(closeOpenJson(text.trimEnd()));
}

function _findNamedTool({
  text,
  toolNames,
}: {
  text: string;
  toolNames: readonly string[];
}): string | undefined {
  const named = /^\s*\{\s*"action"\s*:\s*"([^"]+)"/.exec(text)?.[1];
  return named && toolNames.includes(named) ? named : undefined;
}

/**
 * Reads a local model's output. A tool call that cannot be read comes back
 * as a broken call; anything else that is not a known action, such as prose
 * from a runtime without constrained decoding, is a plain reply.
 */
export function parseLocalAction(
  output: string,
  toolNames: readonly string[],
): LocalAction {
  const text = output.replace(THINKING_BLOCK_PATTERN, "");
  const parsed = _parseJson(text);
  if (!_isRecord(parsed)) {
    const brokenName = _findNamedTool({ text, toolNames });
    return brokenName
      ? { kind: "broken_tool", name: brokenName, text }
      : { kind: "reply", text: text.trim() };
  }
  const action = parsed.action;
  if (typeof action === "string" && toolNames.includes(action)) {
    return {
      kind: "tool",
      name: action,
      args: _isRecord(parsed.args) ? parsed.args : {},
    };
  }
  const replyText = typeof parsed.text === "string" ? parsed.text : text.trim();
  // A small model sometimes writes its tool call inside a reply; run it.
  const nested = replyText.trim().startsWith("{")
    ? parseLocalAction(replyText, toolNames)
    : undefined;
  return nested?.kind === "tool" ? nested : { kind: "reply", text: replyText };
}
