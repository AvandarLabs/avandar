import {
  makeDiscoveryCandidateGroupsFromModelOutput,
  makeDiscoveryCandidateValuesFromModelOutput,
} from "@sbfn/chat/PostChatMessages/parsing/makeDiscoveryCandidateValuesFromModelOutput.ts";
import { match } from "ts-pattern";
import { containsClarificationAnswerLine } from "$/utils/chat/clarificationAnswerFormat.ts";
import { isReadOnlyDiscoveryQuery } from "$/utils/privacy/isReadOnlyDiscoveryQuery.ts";
import type { ChatClarifyRequest } from "$/types/chat.types.ts";

/** Max clarifications per question available to parsing callers. */
export const MAX_CLARIFICATIONS_PER_QUESTION = 3;

type RawClarifyResponseShape = {
  kind?: unknown;
  placeholder?: unknown;
  options?: unknown;
  multi?: unknown;
  query?: unknown;
  column?: unknown;
  candidateValues?: unknown;
  candidateGroups?: unknown;
};

type RawClarifyArgs = {
  question?: unknown;
  rationale?: unknown;
  responseShape?: RawClarifyResponseShape;
};

/**
 * Counts answered clarification turns in the visible chat history. View-change
 * lines are not counted because they lack the `[Clarification answer:` marker.
 */
export function countClarificationsInHistory(
  messages: ReadonlyArray<{ role: string; content: string }>,
): number {
  return messages.filter((message) => {
    return (
      message.role === "user" &&
      containsClarificationAnswerLine(message.content)
    );
  }).length;
}

/**
 * Options the clarification card always adds on its own ("Something else…",
 * "None of the above"), or a model's synonym for them. Offering them again
 * shows the same choice twice.
 */
const CARD_BUILT_IN_OPTIONS = new Set([
  "something else",
  "none of the above",
  "none of these",
  "other",
]);

function _isCardBuiltInOption(option: string): boolean {
  const normalized = option
    .trim()
    .toLowerCase()
    .replace(/[.…!?:]+$/u, "")
    .trim();
  return CARD_BUILT_IN_OPTIONS.has(normalized);
}

function _parseFixedOptionsShape(
  shape: RawClarifyResponseShape,
): ChatClarifyRequest["responseShape"] | undefined {
  if (!Array.isArray(shape.options)) {
    return undefined;
  }
  const options = shape.options
    .filter((option): option is string => {
      return typeof option === "string" && !_isCardBuiltInOption(option);
    })
    .slice(0, 8);
  if (options.length < 2) {
    return undefined;
  }
  return { kind: "fixed_options", options, multi: shape.multi === true };
}

function _parseDiscoveryShape(
  shape: RawClarifyResponseShape,
): ChatClarifyRequest["responseShape"] | undefined {
  if (typeof shape.query !== "string" || typeof shape.column !== "string") {
    return undefined;
  }
  const query = shape.query.trim();
  const column = shape.column.trim();
  if (!isReadOnlyDiscoveryQuery(query) || column.length === 0) {
    return undefined;
  }
  const candidateGroups = makeDiscoveryCandidateGroupsFromModelOutput(
    shape.candidateGroups,
  );
  return {
    kind: "discovery",
    query,
    column,
    multi: shape.multi === true,
    candidateValues: makeDiscoveryCandidateValuesFromModelOutput(
      shape.candidateValues,
    ),
    ...(candidateGroups.length > 0 ? { candidateGroups } : {}),
  };
}

function _parseResponseShape(
  shape: RawClarifyResponseShape,
): ChatClarifyRequest["responseShape"] | undefined {
  return match(shape.kind)
    .with("free_text", (): ChatClarifyRequest["responseShape"] => {
      return {
        kind: "free_text",
        ...(typeof shape.placeholder === "string"
          ? { placeholder: shape.placeholder.slice(0, 80) }
          : {}),
      };
    })
    .with("fixed_options", () => {
      return _parseFixedOptionsShape(shape);
    })
    .with("discovery", () => {
      return _parseDiscoveryShape(shape);
    })
    .otherwise(() => {
      return undefined;
    });
}

/** Parses and bounds a model-generated clarification request. */
export function parseClarify(
  argsJson: string | undefined,
  priorClarifications: number,
): ChatClarifyRequest | undefined {
  if (priorClarifications >= MAX_CLARIFICATIONS_PER_QUESTION || !argsJson) {
    return undefined;
  }

  let parsed: RawClarifyArgs;
  try {
    parsed = JSON.parse(argsJson) as RawClarifyArgs;
  } catch {
    return undefined;
  }

  if (
    typeof parsed.question !== "string" ||
    parsed.question.trim().length === 0
  ) {
    return undefined;
  }

  const shape = parsed.responseShape;
  if (!shape || typeof shape !== "object") {
    return undefined;
  }
  const responseShape = _parseResponseShape(shape);
  if (!responseShape) {
    return undefined;
  }

  const rationale =
    typeof parsed.rationale === "string"
      ? parsed.rationale.trim() || undefined
      : undefined;
  return {
    question: parsed.question.trim(),
    rationale,
    responseShape,
    turnNumber: (priorClarifications + 1) as 1 | 2 | 3,
  };
}
