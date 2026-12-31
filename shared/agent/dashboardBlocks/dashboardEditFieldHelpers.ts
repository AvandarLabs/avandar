import type { ChatDashboardPosition } from "$/types/chat.types.ts";

/** Maximum Unicode code points allowed in a chat-supplied dashboard title. */
export const CHAT_DASHBOARD_TITLE_MAX_LENGTH = 200;

const MARKUP_PATTERN = /<\/?[a-zA-Z][^>]*>|<!--[\s\S]*?-->/;
/**
 * Shape of an opaque dashboard block token. Shared by placement parsing and
 * inventory validation so both accept the same tokens.
 */
export const BLOCK_TOKEN_PATTERN = /^b[1-9][0-9]*$/;

function _hasControlCharacter(text: string): boolean {
  return Array.from(text).some((character) => {
    const code = character.codePointAt(0) ?? 0;
    return code <= 0x1f || (code >= 0x7f && code <= 0x9f);
  });
}

function _isBlockToken(value: unknown): value is string {
  return (
    typeof value === "string" &&
    BLOCK_TOKEN_PATTERN.test(value) &&
    Number.isSafeInteger(Number(value.slice(1)))
  );
}

/**
 * Validates a chat-supplied dashboard title as trimmed, nonempty plain text
 * within the 200-code-point limit. Returns undefined for invalid inputs.
 *
 * Use at wire boundaries such as hosted chat tool parsing and browser
 * dashboard edit application.
 */
export function parseChatTitle(value: unknown): string | undefined {
  if (typeof value !== "string") {
    return undefined;
  }
  const trimmed = value.trim();
  if (
    trimmed === "" ||
    _hasControlCharacter(trimmed) ||
    MARKUP_PATTERN.test(trimmed)
  ) {
    return undefined;
  }
  return Array.from(trimmed).length <= CHAT_DASHBOARD_TITLE_MAX_LENGTH
    ? trimmed
    : undefined;
}

/**
 * Validates a chat-supplied top-level block placement (`"top"`, `"bottom"`,
 * `{ before: "bN" }`, or `{ after: "bN" }`). Returns undefined for invalid
 * values.
 *
 * Use wherever a model emits block placement, such as dashboard block parsing.
 */
export function parsePosition(
  value: unknown,
): ChatDashboardPosition | undefined {
  if (value === "top" || value === "bottom") {
    return value;
  }
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return undefined;
  }
  const keys = Object.keys(value);
  if (keys.length !== 1) {
    return undefined;
  }
  const [key] = keys;
  const candidate = (value as Readonly<Record<string, unknown>>)[key ?? ""];
  if (!_isBlockToken(candidate)) {
    return undefined;
  }
  if (key === "before") {
    return { before: candidate };
  }
  if (key === "after") {
    return { after: candidate };
  }
  return undefined;
}
