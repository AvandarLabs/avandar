import { isDefined } from "@avandar/utils";
import { devLogOfflineChat } from "@/components/ChatPanel/offlineChatHelpers/devLogOfflineChat";
import { getOfflineDatasetFromPrompt } from "@/components/ChatPanel/offlineChatHelpers/getOfflineDatasetFromPrompt/getOfflineDatasetFromPrompt";
import { buildOfflineAnalyzePrompt } from "@/components/ChatPanel/useAvandarChatRuntime/runOfflineChatTurn/runOfflineChatPipeline/buildOfflinePrompts/buildOfflinePrompts";
import { OfflineLlmOutput } from "@/components/ChatPanel/useAvandarChatRuntime/runOfflineChatTurn/runOfflineChatPipeline/OfflineLlmOutput/OfflineLlmOutput";
import {
  appendPhase,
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

async function _runPlainReplyPass({
  args,
  phaseLabels,
}: {
  args: OfflineChatPipelineArgs;
  phaseLabels: string[];
}): Promise<OfflineChatPipelineResult> {
  appendPhase({ args, phaseLabels, label: args.copy.replying });
  const text = await args.engine.complete({
    messages: [
      {
        role: "system",
        content: [
          "You are Avandar offline assistant. Answer briefly in plain language.",
          args.languageInstruction,
        ]
          .filter(isDefined)
          .join("\n\n"),
      },
      ...args.messages.filter((message) => {
        return message.role !== "system";
      }),
    ],
    maxTokens: 300,
  });
  return { assistantText: text.trim(), phaseLabels };
}

async function _runAnalyzePass({
  args,
  phaseLabels,
}: {
  args: OfflineChatPipelineArgs;
  phaseLabels: string[];
}): Promise<OfflineAnalyzeResult | undefined> {
  appendPhase({ args, phaseLabels, label: args.copy.understandingQuestion });
  const analyzeRaw = await args.engine.complete({
    messages: [
      {
        role: "system",
        content: buildOfflineAnalyzePrompt({
          schema: args.schema,
          pageContext: args.pageContext,
          lastUserPrompt: args.lastUserPrompt,
          languageInstruction: args.languageInstruction,
        }),
      },
      { role: "user", content: args.lastUserPrompt },
    ],
    maxTokens: ANALYZE_MAX_TOKENS,
  });
  return OfflineLlmOutput.parseAnalyzeJson(analyzeRaw);
}

function _buildClarificationResult({
  analyze,
  phaseLabels,
}: {
  analyze: OfflineAnalyzeResult & { clarifyQuestion: string };
  phaseLabels: string[];
}): OfflineChatPipelineResult {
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
  phaseLabels,
  analyze,
}: {
  args: OfflineChatPipelineArgs;
  phaseLabels: string[];
  analyze: Awaited<ReturnType<typeof _runAnalyzePass>>;
}): Promise<OfflineChatPipelineResult> {
  const resolvedDataset = _getDatasetFromOfflineChatPrompt({
    args,
    analyzeTableName: analyze?.tableName,
  });
  const generated = await runSqlGenerationPass({
    args,
    phaseLabels,
    options: {
      summary: analyze?.summary ?? "Proceeding with your question.",
      resolvedDataset,
    },
  });
  if (!generated.sql) {
    return {
      assistantText: generated.assistantText || args.copy.noSql,
      phaseLabels,
    };
  }

  const verified = await verifyAndRepairSql({
    args,
    phaseLabels,
    options: {
      initialSql: generated.sql,
      assistantText: generated.assistantText,
      analyzeTableName: analyze?.tableName,
      resolvedDataset,
    },
  });
  return _buildVerifiedSqlResult({ args, phaseLabels, verified });
}

/** Builds the pipeline result from verified SQL, with the app's fallback. */
function _buildVerifiedSqlResult({
  args,
  phaseLabels,
  verified,
}: {
  args: OfflineChatPipelineArgs;
  phaseLabels: string[];
  verified: Awaited<ReturnType<typeof verifyAndRepairSql>>;
}): OfflineChatPipelineResult {
  devLogOfflineChat("runOfflineChatPipeline:finalSql", { sql: verified.sql });
  const fallbackText =
    args.pageContext.app === "data-explorer" ? "" : args.copy.metadataQuery;
  return {
    assistantText: verified.assistantText || fallbackText,
    generatedSql: { sql: verified.sql, prompt: args.lastUserPrompt },
    phaseLabels,
  };
}

/**
 * Multi-pass offline inference: analyze → SQL → deterministic repair → DuckDB
 * → optional column repair → optional LLM fix.
 */
export async function runOfflineChatPipeline(
  args: OfflineChatPipelineArgs,
): Promise<OfflineChatPipelineResult> {
  const phaseLabels: string[] = [];
  const { app } = args.pageContext;
  if (app !== "data-explorer" && app !== "dashboards") {
    return await _runPlainReplyPass({ args, phaseLabels });
  }

  const analyze = await _runAnalyzePass({ args, phaseLabels });
  if (!(analyze?.proceed ?? true) && analyze?.clarifyQuestion) {
    return _buildClarificationResult({
      analyze: { ...analyze, clarifyQuestion: analyze.clarifyQuestion },
      phaseLabels,
    });
  }

  return _runSqlPipeline({ args, phaseLabels, analyze });
}
