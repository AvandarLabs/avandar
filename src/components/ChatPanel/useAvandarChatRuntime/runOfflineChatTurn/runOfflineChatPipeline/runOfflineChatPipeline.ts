import { devLogOfflineChat } from "@/components/ChatPanel/offlineChatHelpers/devLogOfflineChat";
import { getOfflineDatasetFromPrompt } from "@/components/ChatPanel/offlineChatHelpers/getOfflineDatasetFromPrompt/getOfflineDatasetFromPrompt";
import { buildOfflineAnalyzePrompt } from "@/components/ChatPanel/useAvandarChatRuntime/runOfflineChatTurn/runOfflineChatPipeline/buildOfflinePrompts/buildOfflinePrompts";
import { OfflineLlmOutput } from "@/components/ChatPanel/useAvandarChatRuntime/runOfflineChatTurn/runOfflineChatPipeline/OfflineLlmOutput/OfflineLlmOutput";
import {
  runSqlGenerationPass,
  verifyAndRepairSql,
} from "@/components/ChatPanel/useAvandarChatRuntime/runOfflineChatTurn/runOfflineChatPipeline/runOfflineSqlPasses";
import type {
  OfflineAnalyzeResult,
  OfflineChatPipelineArgs,
  OfflineChatPipelineResult,
  OfflineChatSchemaDataset,
} from "$/types/offlineChat.types";

const ANALYZE_MAX_TOKENS = 220;

async function _runPlainReplyPass(
  args: OfflineChatPipelineArgs,
): Promise<OfflineChatPipelineResult> {
  args.onPhase?.("replying");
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
  return { assistantText: text.trim() };
}

async function _runAnalyzePass(
  args: OfflineChatPipelineArgs,
): Promise<OfflineAnalyzeResult | undefined> {
  args.onPhase?.("understanding-question");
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
  };
}

function _getDatasetFromOfflineChatPrompt({
  args,
  analyzeTableName,
}: {
  args: OfflineChatPipelineArgs;
  analyzeTableName?: string;
}): OfflineChatSchemaDataset | undefined {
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

/** Writes the SQL for an analyzed question, then verifies and repairs it. */
async function _runSqlPipeline({
  args,
  analyze,
}: {
  args: OfflineChatPipelineArgs;
  analyze: Awaited<ReturnType<typeof _runAnalyzePass>>;
}): Promise<OfflineChatPipelineResult> {
  const resolvedDataset = _getDatasetFromOfflineChatPrompt({
    args,
    analyzeTableName: analyze?.tableName,
  });
  const generated = await runSqlGenerationPass({
    args,
    options: {
      summary: analyze?.summary ?? "Proceeding with your question.",
      resolvedDataset,
    },
  });
  if (!generated.sql) {
    return { assistantText: generated.assistantText || args.copy.noSql };
  }

  const verified = await verifyAndRepairSql({
    args,
    options: {
      initialSql: generated.sql,
      assistantText: generated.assistantText,
      analyzeTableName: analyze?.tableName,
      resolvedDataset,
    },
  });
  return _buildVerifiedSqlResult({ args, verified });
}

/** Builds the pipeline result from verified SQL, with the app's fallback. */
function _buildVerifiedSqlResult({
  args,
  verified,
}: {
  args: OfflineChatPipelineArgs;
  verified: Awaited<ReturnType<typeof verifyAndRepairSql>>;
}): OfflineChatPipelineResult {
  devLogOfflineChat("runOfflineChatPipeline:finalSql", { sql: verified.sql });
  const fallbackText =
    args.pageContext.app === "data-explorer" ? "" : args.copy.metadataQuery;
  return {
    assistantText: verified.assistantText || fallbackText,
    generatedSql: { sql: verified.sql, prompt: args.lastUserPrompt },
  };
}

/**
 * Multi-pass offline inference: analyze → SQL → deterministic repair → DuckDB
 * → optional column repair → optional LLM fix.
 */
export async function runOfflineChatPipeline(
  args: OfflineChatPipelineArgs,
): Promise<OfflineChatPipelineResult> {
  const { app } = args.pageContext;
  if (app !== "data-explorer" && app !== "dashboards") {
    return await _runPlainReplyPass(args);
  }

  const analyze = await _runAnalyzePass(args);
  if (!(analyze?.proceed ?? true) && analyze?.clarifyQuestion) {
    return _buildClarificationResult({
      ...analyze,
      clarifyQuestion: analyze.clarifyQuestion,
    });
  }

  return _runSqlPipeline({ args, analyze });
}
