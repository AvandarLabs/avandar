import { devLogOfflineChat } from "@/components/ChatPanel/offlineChatHelpers/devLogOfflineChat";
import { getOfflineDatasetFromPrompt } from "@/components/ChatPanel/offlineChatHelpers/getOfflineDatasetFromPrompt/getOfflineDatasetFromPrompt";
import { repairOfflineGeneratedSql } from "@/components/ChatPanel/offlineChatHelpers/repairOfflineGeneratedSql/repairOfflineGeneratedSql";
import {
  buildOfflineAnalyzePrompt,
  buildOfflineFixSqlPrompt,
  buildOfflineSqlPrompt,
} from "@/components/ChatPanel/useAvandarChatRuntime/runOfflineChatTurn/runOfflineChatPipeline/buildOfflinePrompts/buildOfflinePrompts";
import { narrowOfflineSchema } from "@/components/ChatPanel/useAvandarChatRuntime/runOfflineChatTurn/runOfflineChatPipeline/narrowOfflineSchema/narrowOfflineSchema";
import { OfflineLlmOutput } from "@/components/ChatPanel/useAvandarChatRuntime/runOfflineChatTurn/runOfflineChatPipeline/OfflineLlmOutput/OfflineLlmOutput";
import type {
  OfflineAnalyzeResult,
  OfflineChatPipelineArgs,
  OfflineChatPipelineResult,
  OfflineChatSchemaDataset,
} from "$/types/offlineChat.types";

const ANALYZE_MAX_TOKENS = 220;
const SQL_MAX_TOKENS = 450;
const FIX_MAX_TOKENS = 350;

type SqlPassOptions = Readonly<{
  summary: string;
  resolvedDataset: OfflineChatSchemaDataset | undefined;
}>;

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

function _appendPhase(
  phases: string[],
  label: string,
  onPhase?: (label: string) => void,
): void {
  phases.push(label);
  onPhase?.(label);
}

function _hardenExtractedSql(
  args: OfflineChatPipelineArgs,
  options: Readonly<{
    sql: string;
    analyzeTableName?: string;
    resolvedDatasetId?: string;
    executionError?: string;
  }>,
): string {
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

function _buildAssistantTextFromSqlPass(
  pageContext: OfflineChatPipelineArgs["pageContext"],
  sqlPassText: string,
  hasSql: boolean,
): string {
  return pageContext.app === "data-explorer" && hasSql
    ? ""
    : OfflineLlmOutput.stripSqlFence(sqlPassText);
}

function _buildSqlTokenHandler(
  args: OfflineChatPipelineArgs,
  phaseLabels: string[],
): ((delta: string) => void) | undefined {
  if (!args.onPhase) {
    return undefined;
  }
  return (delta: string) => {
    if (delta.length > 0 && !phaseLabels.includes(args.copy.generatingSql)) {
      _appendPhase(phaseLabels, args.copy.generatingSql, args.onPhase);
    }
  };
}

async function _runPlainReplyPass(
  args: OfflineChatPipelineArgs,
  phaseLabels: string[],
): Promise<OfflineChatPipelineResult> {
  _appendPhase(phaseLabels, args.copy.replying, args.onPhase);
  const text = await args.engine.complete({
    messages: [
      {
        role: "system",
        content:
          "You are Avandar offline assistant. Answer briefly in plain language.",
      },
      ...args.messages.filter((message) => {
        return message.role !== "system";
      }),
    ],
    maxTokens: 300,
  });
  return { assistantText: text.trim(), phaseLabels };
}

async function _runAnalyzePass(
  args: OfflineChatPipelineArgs,
  phaseLabels: string[],
): Promise<OfflineAnalyzeResult | undefined> {
  _appendPhase(phaseLabels, args.copy.understandingQuestion, args.onPhase);
  const analyzeRaw = await args.engine.complete({
    messages: [
      {
        role: "system",
        content: buildOfflineAnalyzePrompt({
          schema: args.schema,
          pageContext: args.pageContext,
          lastUserPrompt: args.lastUserPrompt,
        }),
      },
      { role: "user", content: args.lastUserPrompt },
    ],
    maxTokens: ANALYZE_MAX_TOKENS,
  });
  return OfflineLlmOutput.parseAnalyzeJson(analyzeRaw);
}

function _buildClarificationResult(
  analyze: OfflineAnalyzeResult & { clarifyQuestion: string },
  phaseLabels: string[],
): OfflineChatPipelineResult {
  const options = analyze.clarifyOptions;
  return {
    assistantText: analyze.clarifyQuestion,
    clarification: {
      question: analyze.clarifyQuestion,
      responseShape:
        options && options.length >= 2
          ? { kind: "fixed_options", options, multi: false }
          : { kind: "free_text" },
      turnNumber: 1,
    },
    phaseLabels,
  };
}

async function _runSqlGenerationPass(
  args: OfflineChatPipelineArgs,
  phaseLabels: string[],
  options: SqlPassOptions,
): Promise<{ sql: string | undefined; assistantText: string }> {
  const sqlPromptSchema = options.resolvedDataset
    ? narrowOfflineSchema(args.schema, options.resolvedDataset.id)
    : args.schema;
  _appendPhase(phaseLabels, args.copy.writingQuery, args.onPhase);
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
    onToken: _buildSqlTokenHandler(args, phaseLabels),
  });
  const sql = OfflineLlmOutput.extractSql(sqlPassText);
  devLogOfflineChat("runOfflineChatPipeline:sqlExtracted", { rawLlmSql: sql });
  const assistantText = _buildAssistantTextFromSqlPass(
    args.pageContext,
    sqlPassText,
    sql !== undefined,
  );
  return { sql, assistantText };
}

async function _runLlmFixPass(
  args: OfflineChatPipelineArgs,
  phaseLabels: string[],
  options: FixSqlOptions,
): Promise<{ sql: string; assistantText: string }> {
  _appendPhase(phaseLabels, args.copy.fixingQuery, args.onPhase);
  const sqlPassText = await args.engine.complete({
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
  const fixedSql = OfflineLlmOutput.extractSql(sqlPassText);
  if (!fixedSql) {
    return { sql: options.sql, assistantText: options.assistantText };
  }
  const hardened = _hardenExtractedSql(args, {
    sql: fixedSql,
    analyzeTableName: options.analyzeTableName,
    resolvedDatasetId: options.resolvedDataset?.id,
    executionError: options.error,
  });
  await args.executeSql?.(hardened);
  return {
    sql: hardened,
    assistantText: _buildAssistantTextFromSqlPass(
      args.pageContext,
      sqlPassText,
      true,
    ),
  };
}

async function _verifyAndRepairSql(
  args: OfflineChatPipelineArgs,
  phaseLabels: string[],
  options: VerifySqlOptions,
): Promise<{ sql: string; assistantText: string }> {
  _appendPhase(phaseLabels, args.copy.repairingQuery, args.onPhase);
  const resolvedDatasetId = options.resolvedDataset?.id;
  let sql = _hardenExtractedSql(args, {
    sql: options.initialSql,
    analyzeTableName: options.analyzeTableName,
    resolvedDatasetId,
  });
  if (!args.executeSql) {
    return { sql, assistantText: options.assistantText };
  }
  let exec = await args.executeSql(sql);
  if (!exec.ok) {
    sql = _hardenExtractedSql(args, {
      sql,
      analyzeTableName: options.analyzeTableName,
      resolvedDatasetId,
      executionError: exec.error,
    });
    exec = await args.executeSql(sql);
  }
  return exec.ok
    ? { sql, assistantText: options.assistantText }
    : await _runLlmFixPass(args, phaseLabels, {
        sql,
        error: exec.error,
        assistantText: options.assistantText,
        analyzeTableName: options.analyzeTableName,
        resolvedDataset: options.resolvedDataset,
      });
}

function _getDatasetFromOfflineChatPrompt(
  args: OfflineChatPipelineArgs,
  analyzeTableName?: string,
): OfflineChatSchemaDataset | undefined {
  const resolvedDataset = getOfflineDatasetFromPrompt({
    schema: args.schema,
    lastUserPrompt: args.lastUserPrompt,
    openDatasetId: args.pageContext.openDatasetId,
    analyzeTableName,
  });
  devLogOfflineChat("runOfflineChatPipeline:resolvedDataset", {
    resolvedId: resolvedDataset?.id,
    resolvedName: resolvedDataset?.name,
    analyzeTableName,
    lastUserPrompt: args.lastUserPrompt,
  });
  return resolvedDataset;
}

function _isSqlPipelineApp(
  app: OfflineChatPipelineArgs["pageContext"]["app"],
): boolean {
  return app === "data-explorer" || app === "dashboards";
}

/**
 * Multi-pass offline inference: analyze → SQL → deterministic repair → DuckDB
 * → optional column repair → optional LLM fix.
 */
export async function runOfflineChatPipeline(
  args: OfflineChatPipelineArgs,
): Promise<OfflineChatPipelineResult> {
  const phaseLabels: string[] = [];
  if (!_isSqlPipelineApp(args.pageContext.app)) {
    return await _runPlainReplyPass(args, phaseLabels);
  }

  const analyze = await _runAnalyzePass(args, phaseLabels);
  if (!(analyze?.proceed ?? true) && analyze?.clarifyQuestion) {
    return _buildClarificationResult(
      { ...analyze, clarifyQuestion: analyze.clarifyQuestion },
      phaseLabels,
    );
  }

  const resolvedDataset = _getDatasetFromOfflineChatPrompt(
    args,
    analyze?.tableName,
  );
  const generated = await _runSqlGenerationPass(args, phaseLabels, {
    summary: analyze?.summary ?? "Proceeding with your question.",
    resolvedDataset,
  });
  if (!generated.sql) {
    return {
      assistantText: generated.assistantText || args.copy.noSql,
      phaseLabels,
    };
  }

  const verified = await _verifyAndRepairSql(args, phaseLabels, {
    initialSql: generated.sql,
    assistantText: generated.assistantText,
    analyzeTableName: analyze?.tableName,
    resolvedDataset,
  });
  devLogOfflineChat("runOfflineChatPipeline:finalSql", { sql: verified.sql });
  const fallbackText =
    args.pageContext.app === "data-explorer" ? "" : args.copy.metadataQuery;
  return {
    assistantText: verified.assistantText || fallbackText,
    generatedSql: { sql: verified.sql, prompt: args.lastUserPrompt },
    phaseLabels,
  };
}
