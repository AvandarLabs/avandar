import { canAddDashboardBlock } from "@sbfn/chat/PostChatMessages/canAddDashboardBlock.ts";
import { applySqlTableAliasesToParsedAttempt } from "@sbfn/chat/PostChatMessages/parsing/applySqlTableAliasesToParsedAttempt.ts";
import { parseClarify } from "@sbfn/chat/PostChatMessages/parsing/parseClarify.ts";
import { parseCreateCaseTypes } from "@sbfn/chat/PostChatMessages/parsing/parseCreateCaseTypes.ts";
import {
  parseDashboardBlock,
  parseDashboardRename,
} from "@sbfn/chat/PostChatMessages/parsing/parseDashboardBlock.ts";
import { parseProposeCaseType } from "@sbfn/chat/PostChatMessages/parsing/parseProposeCaseType.ts";
import { cleanLlmGeneratedSql } from "@sbfn/chat/utils/cleanLlmGeneratedSql/cleanLlmGeneratedSql.ts";
import { extractSqlFromAssistantText } from "@sbfn/chat/utils/extractSqlFromAssistantText/extractSqlFromAssistantText.ts";
import { DashboardBlockFields } from "$/agent/dashboardBlocks/DashboardBlockFields.ts";
import type { ChatPageContext } from "$/models/chat/ChatPageContext/ChatPageContext.ts";
import type { ChatResponse } from "$/models/chat/ChatResponse/ChatResponse.ts";
import type {
  ChatClarifyRequest,
  ChatCreatedCaseType,
  ChatGeneratedDashboardBlock,
  ChatProposedCaseType,
} from "$/types/chat.types.ts";
import type {
  OpenRouterMessage,
  OpenRouterToolCall,
} from "@sbfn/chat/PostChatMessages/openRouter/sendOpenRouterRequest.ts";
import type { DatasetColumn } from "@sbfn/chat/PostChatMessages/schema/fetchWorkspaceSchema.ts";

/** Public type for parsed attempt. */
export type ParsedAttempt = {
  text: string;
  generatedSql?: ChatResponse.GeneratedSql;
  clarification?: ChatClarifyRequest;
  dashboardBlock?: ChatGeneratedDashboardBlock;
  dashboardRename?: { title: string };
  dashboardEditRejected?: ChatResponse.T["dashboardEditRejected"];
  mapUnavailable?: true;
  createdCaseTypes?: ChatCreatedCaseType[];
  proposedCaseType?: ChatProposedCaseType;
};

type SingleDashboardCallResult = {
  text: string;
  dashboardBlock?: ChatGeneratedDashboardBlock;
  dashboardRename?: { title: string };
  dashboardEditRejected?: ChatResponse.T["dashboardEditRejected"];
};

function _rejectedDashboardCall(
  options: NonNullable<ChatResponse.T["dashboardEditRejected"]>,
): SingleDashboardCallResult {
  return { text: "", dashboardEditRejected: options };
}

const MALFORMED_MAP_KIND_PATTERN = /["']?kind["']?\s*:\s*["']\s*map\s*["']/i;

function _isMapBlockToolCall(call: OpenRouterToolCall | undefined): boolean {
  if (call?.function?.name !== "addDashboardBlock") {
    return false;
  }
  const rawArgs = call.function.arguments ?? "";
  try {
    return DashboardBlockFields.isMapDashboardBlockInput(JSON.parse(rawArgs));
  } catch {
    return MALFORMED_MAP_KIND_PATTERN.test(rawArgs);
  }
}

function _parseExclusiveMapAttempt(options: {
  calls: readonly OpenRouterToolCall[];
  allowedMapIds: ReadonlySet<string> | undefined;
  app?: ChatPageContext.ChatApp;
  dashboardId?: string;
}): ParsedAttempt | undefined {
  const hasMapCall = options.calls.some(_isMapBlockToolCall);
  if (!hasMapCall) {
    return undefined;
  }
  if (options.calls.length !== 1) {
    return { text: "", mapUnavailable: true };
  }
  if (!canAddDashboardBlock(options)) {
    return _rejectedDashboardCall({ kind: "insert", reason: "unavailable" });
  }
  const soleArgs = options.calls[0]?.function?.arguments;
  const block = parseDashboardBlock({
    argsJson: soleArgs,
    allowedMapIds: options.allowedMapIds,
  });
  if (block?.kind !== "Map") {
    return { text: "", mapUnavailable: true };
  }
  return { text: "", dashboardBlock: block };
}

function _findToolCallArgs({
  calls,
  name,
}: {
  calls: readonly OpenRouterToolCall[];
  name: string;
}): string | undefined {
  const match = calls.find((call) => {
    return call?.function?.name === name;
  });
  return match?.function ? (match.function.arguments ?? "") : undefined;
}

function _parseGenerateSqlCall({
  calls,
  lastUserPrompt,
}: {
  calls: readonly OpenRouterToolCall[];
  lastUserPrompt: string;
}): { generatedSql?: ChatResponse.GeneratedSql; sqlSummary: string } {
  const argsJson = _findToolCallArgs({ calls, name: "generateSql" });
  if (argsJson === undefined) {
    return { sqlSummary: "" };
  }
  try {
    const args = JSON.parse(argsJson || "{}");
    if (typeof args.sql === "string" && args.sql.trim()) {
      return {
        generatedSql: {
          sql: cleanLlmGeneratedSql(args.sql),
          prompt: lastUserPrompt,
        },
        sqlSummary: typeof args.summary === "string" ? args.summary.trim() : "",
      };
    }
  } catch {
    // Malformed tool args are ignored.
  }
  return { sqlSummary: "" };
}

type ParseFallbackSqlAndBlockOptions = {
  calls: readonly OpenRouterToolCall[];
  attemptText: string;
  text: string;
  lastUserPrompt: string;
  skipSqlExtraction?: boolean;
  app?: ChatPageContext.ChatApp;
  dashboardId?: string;
};

function _isDashboardToolCall(call: OpenRouterToolCall): boolean {
  const name = call?.function?.name;
  return name === "addDashboardBlock" || name === "renameDashboard";
}

function _parseSingleDashboardCall(options: {
  call: OpenRouterToolCall | undefined;
  text: string;
  app?: ChatPageContext.ChatApp;
  dashboardId?: string;
}): SingleDashboardCallResult {
  const args = options.call?.function?.arguments ?? "";
  if (options.call?.function?.name === "renameDashboard") {
    if (options.app !== "dashboards" || !options.dashboardId) {
      return _rejectedDashboardCall({ kind: "rename", reason: "unavailable" });
    }
    const dashboardRename = parseDashboardRename(args);
    return dashboardRename
      ? { text: options.text, dashboardRename }
      : _rejectedDashboardCall({ kind: "rename", reason: "invalid" });
  }
  if (!canAddDashboardBlock(options)) {
    return _rejectedDashboardCall({ kind: "insert", reason: "unavailable" });
  }
  const dashboardBlock = parseDashboardBlock({ argsJson: args });
  return dashboardBlock
    ? { text: options.text, dashboardBlock }
    : _rejectedDashboardCall({ kind: "insert", reason: "invalid" });
}

type ParseFallbackSqlAndBlockResult = SingleDashboardCallResult & {
  generatedSql?: ChatResponse.GeneratedSql;
};

function _parseFallbackSqlAndBlock(
  options: ParseFallbackSqlAndBlockOptions,
): ParseFallbackSqlAndBlockResult {
  const dashboardCalls = options.calls.filter(_isDashboardToolCall);
  if (
    dashboardCalls.length === 0 &&
    !options.skipSqlExtraction &&
    options.attemptText.length > 0
  ) {
    const extracted = extractSqlFromAssistantText(options.attemptText);
    if (extracted) {
      return {
        text: extracted.textWithoutSql,
        generatedSql: {
          sql: cleanLlmGeneratedSql(extracted.sql),
          prompt: options.lastUserPrompt,
        },
      };
    }
  }
  if (dashboardCalls.length === 0) {
    return { text: options.text };
  }
  if (dashboardCalls.length > 1) {
    const kind =
      dashboardCalls[0]?.function?.name === "renameDashboard"
        ? "rename"
        : "insert";
    return {
      text: "",
      dashboardEditRejected: { kind, reason: "invalid" },
    };
  }
  return _parseSingleDashboardCall({
    call: dashboardCalls[0],
    text: options.text,
    app: options.app,
    dashboardId: options.dashboardId,
  });
}

type ParsePrimaryToolCallsResult = {
  createdCaseTypes?: ChatCreatedCaseType[];
  proposedCaseType?: ChatProposedCaseType;
  generatedSql?: ChatResponse.GeneratedSql;
  sqlSummary: string;
  clarification?: ChatClarifyRequest;
};

function _parsePrimaryToolCalls(options: {
  calls: readonly OpenRouterToolCall[];
  lastUserPrompt: string;
  priorClarifications: number;
  columns: readonly DatasetColumn[];
}): ParsePrimaryToolCallsResult {
  const { calls } = options;
  const createCasesArgs = _findToolCallArgs({
    calls,
    name: "createCaseTypes",
  });
  const createdCaseTypes =
    createCasesArgs !== undefined
      ? parseCreateCaseTypes(createCasesArgs)
      : undefined;
  const proposeArgs = !createdCaseTypes
    ? _findToolCallArgs({ calls, name: "proposeCaseType" })
    : undefined;
  const proposedCaseType =
    proposeArgs !== undefined
      ? parseProposeCaseType(proposeArgs, { columns: options.columns })
      : undefined;
  const { generatedSql, sqlSummary } = _parseGenerateSqlCall({
    calls,
    lastUserPrompt: options.lastUserPrompt,
  });
  const clarifyArgs =
    !generatedSql && !createdCaseTypes && !proposedCaseType
      ? _findToolCallArgs({ calls, name: "clarify" })
      : undefined;
  const clarification =
    clarifyArgs !== undefined
      ? parseClarify(clarifyArgs, options.priorClarifications)
      : undefined;
  return {
    createdCaseTypes,
    proposedCaseType,
    generatedSql,
    sqlSummary,
    clarification,
  };
}

type ParseOpenRouterResponseOptions = {
  message: OpenRouterMessage | undefined;
  attemptText: string;
  lastUserPrompt: string;
  priorClarifications: number;
  datasets?: ReadonlyArray<{ id: string; name: string }>;
  concepts?: ReadonlyArray<{ id: string; name: string }>;
  /** Catalog columns, so proposed value rules are held to their types. */
  columns: readonly DatasetColumn[];
  skipSqlExtraction?: boolean;
  app?: ChatPageContext.ChatApp;
  dashboardId?: string;
  /** Caller-readable map ids in the active workspace, when lookup succeeded. */
  allowedMapIds?: ReadonlySet<string>;
};

function _parseNonMapResponse({
  options,
  calls,
}: {
  options: ParseOpenRouterResponseOptions;
  calls: readonly OpenRouterToolCall[];
}): ParsedAttempt {
  const primary = _parsePrimaryToolCalls({
    calls,
    lastUserPrompt: options.lastUserPrompt,
    priorClarifications: options.priorClarifications,
    columns: options.columns,
  });
  const hasDashboardCall = calls.some(_isDashboardToolCall);
  const baseText = options.attemptText || primary.sqlSummary;
  const hasPrimaryResult = Boolean(
    primary.generatedSql ||
    primary.clarification ||
    primary.createdCaseTypes ||
    primary.proposedCaseType,
  );
  const fallback = hasPrimaryResult
    ? { text: hasDashboardCall ? "" : baseText }
    : _parseFallbackSqlAndBlock({ ...options, calls, text: baseText });
  return applySqlTableAliasesToParsedAttempt({
    parsed: {
      text: fallback.text,
      generatedSql: primary.generatedSql ?? fallback.generatedSql,
      clarification: primary.clarification,
      dashboardBlock: fallback.dashboardBlock,
      dashboardRename: fallback.dashboardRename,
      dashboardEditRejected: fallback.dashboardEditRejected,
      createdCaseTypes: primary.createdCaseTypes,
      proposedCaseType: primary.proposedCaseType,
    },
    datasets: options.datasets ?? [],
    concepts: options.concepts ?? [],
  });
}

/**
 * Parses one OpenRouter message into the chat response alternatives.
 * Called by `runChatAttemptsWithEscalation`.
 */
export function parseOpenRouterResponse(
  options: ParseOpenRouterResponseOptions,
): ParsedAttempt {
  const calls: OpenRouterToolCall[] = options.message?.tool_calls ?? [];
  const mapAttempt = _parseExclusiveMapAttempt({
    calls,
    allowedMapIds: options.allowedMapIds,
    app: options.app,
    dashboardId: options.dashboardId,
  });
  return mapAttempt ?? _parseNonMapResponse({ options, calls });
}
