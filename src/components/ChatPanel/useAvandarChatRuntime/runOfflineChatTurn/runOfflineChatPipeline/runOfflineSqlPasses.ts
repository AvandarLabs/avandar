import { devLogOfflineChat } from "@/components/ChatPanel/offlineChatHelpers/devLogOfflineChat";
import { repairOfflineGeneratedSql } from "@/components/ChatPanel/offlineChatHelpers/repairOfflineGeneratedSql/repairOfflineGeneratedSql";
import {
  buildOfflineFixSqlPrompt,
  buildOfflineSqlPrompt,
} from "@/components/ChatPanel/useAvandarChatRuntime/runOfflineChatTurn/runOfflineChatPipeline/buildOfflinePrompts/buildOfflinePrompts";
import { narrowOfflineSchema } from "@/components/ChatPanel/useAvandarChatRuntime/runOfflineChatTurn/runOfflineChatPipeline/narrowOfflineSchema/narrowOfflineSchema";
import { OfflineLlmOutput } from "@/components/ChatPanel/useAvandarChatRuntime/runOfflineChatTurn/runOfflineChatPipeline/OfflineLlmOutput/OfflineLlmOutput";
import type {
  OfflineChatPipelineArgs,
  OfflineChatSchemaDataset,
} from "$/types/offlineChat.types";

const SQL_MAX_TOKENS = 450;
const FIX_MAX_TOKENS = 350;

type VerifySqlOptions = Readonly<{
  initialSql: string;
  assistantText: string;
  analyzeTableName?: string;
  resolvedDataset: OfflineChatSchemaDataset | undefined;
}>;

type FixSqlOptions = Readonly<{
  sql: string;
  error: string;
  assistantText: string;
  analyzeTableName?: string;
  resolvedDataset: OfflineChatSchemaDataset | undefined;
}>;

function _hardenExtractedSql({
  args,
  options,
}: {
  args: OfflineChatPipelineArgs;
  options: Readonly<{
    sql: string;
    analyzeTableName?: string;
    resolvedDatasetId?: string;
    executionError?: string;
  }>;
}): string {
  const repaired = repairOfflineGeneratedSql({
    sql: options.sql,
    schema: args.schema,
    lastUserPrompt: args.lastUserPrompt,
    openDatasetId: args.pageContext.openDatasetId,
    analyzeTableName: options.analyzeTableName,
    resolvedDatasetId: options.resolvedDatasetId,
    executionError: options.executionError,
  });
  devLogOfflineChat("hardenExtractedSql", {
    sqlIn: options.sql,
    sqlOut: repaired.sql,
    resolvedDatasetId: options.resolvedDatasetId,
    appliedSteps: repaired.appliedSteps,
  });
  return repaired.sql;
}

function _buildAssistantTextFromSqlPass({
  pageContext,
  sqlPassText,
  hasSql,
}: {
  pageContext: OfflineChatPipelineArgs["pageContext"];
  sqlPassText: string;
  hasSql: boolean;
}): string {
  return pageContext.app === "data-explorer" && hasSql
    ? ""
    : OfflineLlmOutput.stripSqlFence(sqlPassText);
}

/** Writes the SQL for the question, then returns the SQL and assistant text. */
export async function runSqlGenerationPass({
  args,
  options,
}: {
  args: OfflineChatPipelineArgs;
  options: Readonly<{
    summary: string;
    resolvedDataset: OfflineChatSchemaDataset | undefined;
  }>;
}): Promise<{ sql: string | undefined; assistantText: string }> {
  const sqlPromptSchema = options.resolvedDataset
    ? narrowOfflineSchema(args.schema, options.resolvedDataset.id)
    : args.schema;
  args.onPhase?.("writing-query");
  const sqlPassText = await args.engine.complete({
    messages: [
      {
        role: "system",
        content: buildOfflineSqlPrompt({
          schema: sqlPromptSchema,
          pageContext: args.pageContext,
          analysisSummary: options.summary,
          lastUserPrompt: args.lastUserPrompt,
          resolvedDataset: options.resolvedDataset,
          lastSql: args.lastSql,
          lastError: args.lastError,
        }),
      },
      { role: "user", content: args.lastUserPrompt },
    ],
    maxTokens: SQL_MAX_TOKENS,
  });
  const sql = OfflineLlmOutput.extractSql(sqlPassText);
  devLogOfflineChat("runOfflineChatPipeline:sqlExtracted", { rawLlmSql: sql });
  const assistantText = _buildAssistantTextFromSqlPass({
    pageContext: args.pageContext,
    sqlPassText,
    hasSql: sql !== undefined,
  });
  return { sql, assistantText };
}

/** Hardens SQL with the verify pass's table and dataset context. */
function _hardenVerifySql({
  args,
  options,
  sql,
  executionError,
}: {
  args: OfflineChatPipelineArgs;
  options: VerifySqlOptions;
  sql: string;
  executionError?: string;
}): string {
  return _hardenExtractedSql({
    args,
    options: {
      sql,
      analyzeTableName: options.analyzeTableName,
      resolvedDatasetId: options.resolvedDataset?.id,
      executionError,
    },
  });
}

/** Asks the model for a corrected SQL statement and returns its reply text. */
async function _requestFixedSqlReply({
  args,
  options,
}: {
  args: OfflineChatPipelineArgs;
  options: FixSqlOptions;
}): Promise<string> {
  return args.engine.complete({
    messages: [
      {
        role: "system",
        content: buildOfflineFixSqlPrompt({
          schema: args.schema,
          sql: options.sql,
          error: options.error,
          lastUserPrompt: args.lastUserPrompt,
          resolvedDataset: options.resolvedDataset,
        }),
      },
      { role: "user", content: "Fix the SQL." },
    ],
    maxTokens: FIX_MAX_TOKENS,
  });
}

async function _runLlmFixPass({
  args,
  options,
}: {
  args: OfflineChatPipelineArgs;
  options: FixSqlOptions;
}): Promise<{ sql: string; assistantText: string }> {
  args.onPhase?.("fixing-query");
  const sqlPassText = await _requestFixedSqlReply({ args, options });
  const fixedSql = OfflineLlmOutput.extractSql(sqlPassText);
  if (!fixedSql) {
    return { sql: options.sql, assistantText: options.assistantText };
  }
  const hardened = _hardenExtractedSql({
    args,
    options: {
      sql: fixedSql,
      analyzeTableName: options.analyzeTableName,
      resolvedDatasetId: options.resolvedDataset?.id,
      executionError: options.error,
    },
  });
  if (args.executeSql) {
    args.onPhase?.("running-query");
    await args.executeSql(hardened);
  }
  return {
    sql: hardened,
    assistantText: _buildAssistantTextFromSqlPass({
      pageContext: args.pageContext,
      sqlPassText,
      hasSql: true,
    }),
  };
}

/**
 * Hardens the SQL, runs it, and asks the model to fix it if DuckDB rejects
 * it.
 */
export async function verifyAndRepairSql({
  args,
  options,
}: {
  args: OfflineChatPipelineArgs;
  options: VerifySqlOptions;
}): Promise<{ sql: string; assistantText: string }> {
  let sql = _hardenVerifySql({ args, options, sql: options.initialSql });
  if (!args.executeSql) {
    return { sql, assistantText: options.assistantText };
  }
  args.onPhase?.("running-query");
  let executionResult = await args.executeSql(sql);
  if (!executionResult.ok) {
    sql = _hardenVerifySql({
      args,
      options,
      sql,
      executionError: executionResult.error,
    });
    executionResult = await args.executeSql(sql);
  }
  return executionResult.ok
    ? { sql, assistantText: options.assistantText }
    : await _runLlmFixPass({
        args,
        options: {
          sql,
          error: executionResult.error,
          assistantText: options.assistantText,
          analyzeTableName: options.analyzeTableName,
          resolvedDataset: options.resolvedDataset,
        },
      });
}
