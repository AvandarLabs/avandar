import { Model } from "@avandar/models";
import {
  countClarificationsInHistory,
  MAX_CLARIFICATIONS_PER_QUESTION,
} from "@sbfn/chat/PostChatMessages/parsing/parseClarify.ts";
import { caseTypeDraftIntro } from "@sbfn/chat/PostChatMessages/parsing/parseProposeCaseType.ts";
import { annotateClarificationAnswersForModel } from "@sbfn/chat/PostChatMessages/prompt/annotateClarificationAnswersForModel.ts";
import { buildCaseManagerSystemPrompt } from "@sbfn/chat/PostChatMessages/prompt/buildCaseManagerSystemPrompt.ts";
import {
  dashboardMapCapableAddendum,
  unifiedSystemPrefix,
} from "@sbfn/chat/PostChatMessages/prompt/buildSystemPrompts.ts";
import { getLastUserPromptFromMessages } from "@sbfn/chat/PostChatMessages/prompt/getLastUserPromptFromMessages.ts";
import { makeChatToolConfigFromOptions } from "@sbfn/chat/PostChatMessages/prompt/makeChatToolConfigFromOptions.ts";
import { makeChatTurnSuffixFromOptions } from "@sbfn/chat/PostChatMessages/prompt/makeChatTurnSuffixFromOptions.ts";
import { ReplyLanguageRules } from "@sbfn/chat/PostChatMessages/prompt/ReplyLanguageRules/ReplyLanguageRules.ts";
import { runChatAttemptsWithEscalation } from "@sbfn/chat/PostChatMessages/runChatAttemptsWithEscalation/runChatAttemptsWithEscalation.ts";
import { buildSqlSystemPrompt } from "@sbfn/chat/utils/buildSqlSystemPrompt/buildSqlSystemPrompt.ts";
import { DashboardMaps } from "$/agent/dashboardMaps/DashboardMaps/DashboardMaps.ts";
import { SqlTableAlias } from "$/models/chat/SqlTableAlias/SqlTableAlias.ts";
import type { DashboardMapContext } from "$/agent/dashboardMaps/DashboardMaps/DashboardMaps.ts";
import type { ChatClientMessage } from "$/models/chat/ChatClientMessage/ChatClientMessage.ts";
import type { ChatPageContext } from "$/models/chat/ChatPageContext/ChatPageContext.ts";
import type { ChatResponse } from "$/models/chat/ChatResponse/ChatResponse.ts";
import type { ChatRetryContext } from "$/types/chat.types.ts";
import type { OpenRouterUsage } from "@sbfn/chat/PostChatMessages/openRouter/OpenRouterUsage.ts";
import type { ParsedAttempt } from "@sbfn/chat/PostChatMessages/parsing/parseOpenRouterResponse.ts";
import type { WorkspaceChatSchema } from "@sbfn/chat/PostChatMessages/schema/fetchWorkspaceSchema.ts";

/** Everything one chat turn needs, after auth, consent, and schema loading. */
export type RunChatTurnOptions = {
  messages: readonly ChatClientMessage.T[];
  context: ChatPageContext.T;
  model: string;
  retryContext: ChatRetryContext | undefined;
  schema: WorkspaceChatSchema;
  apiKey: string;
  referer: string;
  /** Caller-scoped saved map metadata for opted-in unified chat turns. */
  dashboardMaps?: DashboardMapContext;
  /** The app's language. The case type wizard opens in it. */
  appLocale?: string;
};

const LEGACY_MAP_FALLBACK = "I could not add a map to your dashboard.";

function _buildSystemContent(
  options: Readonly<RunChatTurnOptions> & {
    lastUserPrompt: string;
    formattedMapsText: string | undefined;
  },
): string {
  const { schema, context, lastUserPrompt, formattedMapsText } = options;
  if (context.app === "case-manager") {
    return buildCaseManagerSystemPrompt({
      datasets: schema.datasets,
      columns: schema.columns,
      concepts: schema.concepts,
      appLocale: options.appLocale,
    });
  }
  const sqlSystemPrompt = buildSqlSystemPrompt({
    prompt: lastUserPrompt,
    datasets: schema.datasets,
    columns: schema.columns,
    concepts: schema.concepts,
    conceptAttributes: schema.conceptAttributes,
    conceptStatuses: schema.conceptStatuses,
    includeSpatialDocumentation: false,
    includeColumnTypes: formattedMapsText !== undefined,
  });
  const basePrompt = `${unifiedSystemPrefix}\n\n${ReplyLanguageRules.chat}\n\n${sqlSystemPrompt}`;
  return formattedMapsText
    ? `${basePrompt}\n\n${dashboardMapCapableAddendum}\n\n${formattedMapsText}`
    : basePrompt;
}

function _buildRequestBody(
  options: Readonly<RunChatTurnOptions> & {
    lastUserPrompt: string;
    clarificationCapReached: boolean;
    formattedMapsText: string | undefined;
  },
): Record<string, unknown> {
  const { context, retryContext, lastUserPrompt } = options;
  const supportsDashboardMaps =
    context.app !== "case-manager" && options.formattedMapsText !== undefined;
  const turnSuffix =
    context.app === "case-manager"
      ? ""
      : makeChatTurnSuffixFromOptions({
          context,
          retryContext,
          lastUserPrompt,
        });
  return {
    model: options.model,
    messages: [
      { role: "system", content: _buildSystemContent(options) },
      ...annotateClarificationAnswersForModel(options.messages),
      ...(turnSuffix ? [{ role: "user", content: turnSuffix }] : []),
    ],
    temperature: 0.3,
    ...makeChatToolConfigFromOptions({
      clarificationCapReached: options.clarificationCapReached,
      app: context.app,
      supportsDashboardMaps,
    }),
  };
}

/**
 * Builds the assistant text and names any server-authored fixed sentence so
 * the browser can show it in the user's language.
 */
function _buildAssistantReply(options: {
  parsed: ParsedAttempt;
  app: ChatPageContext.T["app"];
  supportsDashboardMaps: boolean;
}): { assistantText: string; fixedReply?: ChatResponse.T["fixedReply"] } {
  const { parsed, app, supportsDashboardMaps } = options;
  if (parsed.mapUnavailable) {
    return supportsDashboardMaps
      ? { assistantText: "" }
      : { assistantText: LEGACY_MAP_FALLBACK, fixedReply: "map_not_added" };
  }
  if (parsed.text) {
    return { assistantText: parsed.text };
  }
  if (parsed.generatedSql || parsed.dashboardBlock) {
    return { assistantText: "" };
  }
  if (parsed.clarification) {
    return { assistantText: parsed.clarification.question };
  }
  if (parsed.createdCaseTypes?.length) {
    const names = parsed.createdCaseTypes.map((caseType) => {
      return caseType.name;
    });
    return { assistantText: names.join(", ") };
  }
  if (parsed.proposedCaseType) {
    return {
      assistantText: caseTypeDraftIntro(parsed.proposedCaseType.name),
      fixedReply: "case_type_draft_ready",
    };
  }
  return app === "case-manager"
    ? {
        assistantText:
          "I could not create those case types. Try choosing again or describing what you want.",
        fixedReply: "case_types_not_created",
      }
    : {
        assistantText:
          "I could not generate a query for that. Try rephrasing.",
        fixedReply: "query_not_generated",
      };
}

function _toChatResponse({
  parsed,
  app,
  supportsDashboardMaps,
}: {
  parsed: ParsedAttempt;
  app: ChatPageContext.T["app"];
  supportsDashboardMaps: boolean;
}): ChatResponse.T {
  const { generatedSql, clarification, dashboardBlock } = parsed;
  const { assistantText, fixedReply } = _buildAssistantReply({
    parsed,
    app,
    supportsDashboardMaps,
  });
  return Model.make("ChatResponse", {
    assistantText,
    ...(fixedReply ? { fixedReply } : {}),
    ...(generatedSql ? { generatedSql: generatedSql } : {}),
    ...(clarification ? { clarification } : {}),
    ...(dashboardBlock ? { dashboardBlock } : {}),
    ...(parsed.mapUnavailable && supportsDashboardMaps
      ? { mapUnavailable: true }
      : {}),
    ...(parsed.createdCaseTypes
      ? { createdCaseTypes: parsed.createdCaseTypes }
      : {}),
    ...(parsed.proposedCaseType
      ? { proposedCaseType: parsed.proposedCaseType }
      : {}),
  });
}

/** What one chat turn produced, before the route shapes it for the client. */
type RunChatTurnResult = {
  result: ChatResponse.T;
  parsed: ParsedAttempt;
  attemptCount: number;
  usage: OpenRouterUsage;
  lastUserPrompt: string;
};

function _buildMapPromptSection(options: Readonly<RunChatTurnOptions>) {
  if (
    options.context.app === "case-manager" ||
    options.dashboardMaps === undefined
  ) {
    return undefined;
  }
  return DashboardMaps.makePromptSectionFromContext({
    context: options.dashboardMaps,
    aliases: SqlTableAlias.fromSchema({
      datasets: options.schema.datasets,
      concepts: options.schema.concepts,
    }),
  });
}

/**
 * Runs one chat turn against a loaded workspace schema: builds the prompt and
 * tools for the page, calls OpenRouter (escalating on empty answers), and
 * turns the model's output into the response the client applies. Kept free of
 * auth and database access so the turn can also run outside the HTTP route,
 * for example in the AI harness eval.
 */
export async function runChatTurn(
  options: Readonly<RunChatTurnOptions>,
): Promise<RunChatTurnResult> {
  const lastUserPrompt = getLastUserPromptFromMessages(options.messages);
  const priorClarifications = countClarificationsInHistory(options.messages);
  const mapPromptSection = _buildMapPromptSection(options);
  const requestBody = _buildRequestBody({
    ...options,
    lastUserPrompt,
    clarificationCapReached:
      priorClarifications >= MAX_CLARIFICATIONS_PER_QUESTION,
    formattedMapsText: mapPromptSection?.text,
  });
  const { parsed, attemptCount, usage } = await runChatAttemptsWithEscalation({
    requestBody,
    apiKey: options.apiKey,
    referer: options.referer,
    lastUserPrompt,
    priorClarifications,
    datasets: options.schema.datasets,
    concepts: options.schema.concepts,
    columns: options.schema.columns,
    skipSqlExtraction: options.context.app === "case-manager",
    allowedMapIds: mapPromptSection?.allowedMapIds,
  });
  return {
    result: _toChatResponse({
      parsed,
      app: options.context.app,
      supportsDashboardMaps: mapPromptSection !== undefined,
    }),
    parsed,
    attemptCount,
    usage,
    lastUserPrompt,
  };
}
