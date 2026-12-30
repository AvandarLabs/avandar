import { OpenRouterUsage } from "@sbfn/chat/PostChatMessages/openRouter/OpenRouterUsage.ts";
import { sendOpenRouterRequest } from "@sbfn/chat/PostChatMessages/openRouter/sendOpenRouterRequest.ts";
import { isEmptyParsedAttempt } from "@sbfn/chat/PostChatMessages/parsing/isEmptyParsedAttempt.ts";
import { parseOpenRouterResponse } from "@sbfn/chat/PostChatMessages/parsing/parseOpenRouterResponse.ts";
import type { ChatPageContext } from "$/models/chat/ChatPageContext/ChatPageContext.ts";
import type { ParsedAttempt } from "@sbfn/chat/PostChatMessages/parsing/parseOpenRouterResponse.ts";
import type { DatasetColumn } from "@sbfn/chat/PostChatMessages/schema/fetchWorkspaceSchema.ts";

type EscalationOptions = Readonly<{
  requestBody: Record<string, unknown>;
  apiKey: string;
  referer: string;
  lastUserPrompt: string;
  priorClarifications: number;
  datasets?: ReadonlyArray<{ id: string; name: string }>;
  concepts?: ReadonlyArray<{ id: string; name: string }>;
  /** Catalog columns, so proposed value rules are held to their types. */
  columns: readonly DatasetColumn[];
  skipSqlExtraction?: boolean;
  app?: ChatPageContext.ChatApp;
  dashboardId?: string;
  allowedMapIds?: ReadonlySet<string>;
}>;

async function _runSingleAttempt({
  options,
  attemptRequestBody,
}: {
  options: EscalationOptions;
  attemptRequestBody: Record<string, unknown>;
}): Promise<{ parsed: ParsedAttempt; usage: OpenRouterUsage }> {
  const attempt = await sendOpenRouterRequest({
    requestBody: attemptRequestBody,
    apiKey: options.apiKey,
    referer: options.referer,
  });
  const parsed = parseOpenRouterResponse({
    message: attempt.message,
    attemptText: attempt.text,
    lastUserPrompt: options.lastUserPrompt,
    priorClarifications: options.priorClarifications,
    datasets: options.datasets,
    concepts: options.concepts,
    columns: options.columns,
    skipSqlExtraction: options.skipSqlExtraction,
    app: options.app,
    dashboardId: options.dashboardId,
    allowedMapIds: options.allowedMapIds,
  });
  return { parsed, usage: attempt.usage };
}

/**
 * Runs a chat turn against OpenRouter, escalating up to three times while the
 * model returns nothing usable.
 *
 * Attempt 1 is the plain call. Attempt 2 repeats it verbatim at a higher
 * temperature, so a retry draws something meaningfully different rather than
 * the same emptiness twice. Attempt 3 forces the model to pick one of the
 * registered tools, and is skipped on the generic surface where the request
 * carries no tools to choose from.
 *
 * Returns the parsed attempt alongside how many calls it took and the tokens
 * and cost of every call.
 * `analytics.chat_health` averages that count into `avg_attempt_count`, which
 * is how often this escalation is visible on the dashboard. A non-2xx response
 * throws, leaving the caller to record the failure.
 */
export async function runChatAttemptsWithEscalation(
  options: EscalationOptions,
): Promise<{
  parsed: ParsedAttempt;
  attemptCount: number;
  usage: OpenRouterUsage;
}> {
  let attemptCount = 0;
  let usage = OpenRouterUsage.empty;
  const runNext = async (
    body: Record<string, unknown>,
  ): Promise<ParsedAttempt> => {
    attemptCount += 1;
    const result = await _runSingleAttempt({
      options,
      attemptRequestBody: body,
    });
    usage = OpenRouterUsage.add(usage, result.usage);
    return result.parsed;
  };

  let parsed = await runNext(options.requestBody);
  if (isEmptyParsedAttempt(parsed)) {
    parsed = await runNext({ ...options.requestBody, temperature: 0.5 });
  }
  const hasTools =
    Array.isArray(options.requestBody.tools) &&
    (options.requestBody.tools as unknown[]).length > 0;
  if (isEmptyParsedAttempt(parsed) && hasTools) {
    parsed = await runNext({
      ...options.requestBody,
      temperature: 0.5,
      tool_choice: "required",
    });
  }

  return { parsed, attemptCount, usage };
}
