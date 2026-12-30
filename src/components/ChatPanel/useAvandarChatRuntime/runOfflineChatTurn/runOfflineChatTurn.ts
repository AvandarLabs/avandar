import { propEq } from "@avandar/utils";
import { devLogOfflineChat } from "@/components/ChatPanel/offlineChatHelpers/devLogOfflineChat";
import { ensureOfflineChatSchema } from "@/components/ChatPanel/useAvandarChatRuntime/runOfflineChatTurn/ensureOfflineChatSchema/ensureOfflineChatSchema";
import { fetchOfflineChatSchema } from "@/components/ChatPanel/useAvandarChatRuntime/runOfflineChatTurn/fetchOfflineChatSchema/fetchOfflineChatSchema";
import { runOfflineChatPipeline } from "@/components/ChatPanel/useAvandarChatRuntime/runOfflineChatTurn/runOfflineChatPipeline/runOfflineChatPipeline";
import { OfflineChatEngineStore } from "@/stores/OfflineChatEngineStore/OfflineChatEngineStore";
import type { ChatClientMessage } from "$/models/chat/ChatClientMessage/ChatClientMessage";
import type { ChatPageContext } from "$/models/chat/ChatPageContext/ChatPageContext";
import type { Workspace } from "$/models/Workspace/Workspace";
import type {
  OfflineChatEngine,
  OfflineChatPhase,
  OfflineChatPipelineCopy,
  OfflineChatSchema,
  OfflineChatTurnResult,
} from "$/types/offlineChat.types";
import type { ChatTurnStep } from "@/components/ChatPanel/ChatTurnProgress/ChatTurnStep.types";
import type { ChatTurnProgressReporter } from "@/components/ChatPanel/ChatTurnProgress/createChatTurnProgressReporter/createChatTurnProgressReporter";

/** Public type for run offline chat turn args. */
export type RunOfflineChatTurnArgs = {
  workspace: Workspace.T;
  pageContext: ChatPageContext.T;
  messages: readonly ChatClientMessage.T[];
  navigatorOnLine: boolean;
  copy: OfflineChatPipelineCopy;
  executeSql?: (
    sql: string,
  ) => Promise<{ ok: true } | { ok: false; error: string }>;
  /** Reports each part of the turn when its work starts. */
  progress?: ChatTurnProgressReporter;
};

const STEP_BY_PHASE: Readonly<Record<OfflineChatPhase, ChatTurnStep>> = {
  replying: "working-on-case-type",
  "understanding-question": "working-on-case-type",
  "writing-query": "deciding",
  "running-query": "getting-results",
  "fixing-query": "retrying-after-failure",
};

/** The engine, reporting when a completion has to load its model first. */
async function _getReportingEngine(
  progress: ChatTurnProgressReporter | undefined,
): Promise<OfflineChatEngine> {
  const engine = await OfflineChatEngineStore.ensureEngine();
  return {
    ...engine,
    complete: (request) => {
      return engine.complete({
        ...request,
        onLoadingChange: progress?.setLoadingOfflineAssistant,
      });
    },
  };
}

async function _loadOfflineChatSchema(
  args: RunOfflineChatTurnArgs,
): Promise<OfflineChatSchema> {
  const fetchedSchema = await fetchOfflineChatSchema({
    workspace: args.workspace,
    openDatasetId: args.pageContext.openDatasetId,
    navigatorOnLine: args.navigatorOnLine,
  });
  const schema = ensureOfflineChatSchema({
    schema: fetchedSchema,
    openDatasetId: args.pageContext.openDatasetId,
  });
  devLogOfflineChat("runOfflineChatTurn:schema", {
    navigatorOnLine: args.navigatorOnLine,
    pageContext: args.pageContext,
    fetchedDatasetCount: fetchedSchema.datasets.length,
    schemaDatasetCount: schema.datasets.length,
    datasets: schema.datasets.map((dataset) => {
      return { id: dataset.id, name: dataset.name };
    }),
  });
  return schema;
}

/**
 * Runs an offline chat turn and returns assistant text, generated SQL, and any
 * clarification.
 * Use it, for example, to answer a chat prompt with the local model.
 */
export async function runOfflineChatTurn(
  args: RunOfflineChatTurnArgs,
): Promise<OfflineChatTurnResult> {
  const lastUserPrompt =
    [...args.messages].reverse().find(propEq("role", "user"))?.content ?? "";
  args.progress?.report("reading-datasets");
  const schema = await _loadOfflineChatSchema(args);
  const engine = await _getReportingEngine(args.progress);
  const pipelineMessages = args.messages.map((message) => {
    return { role: message.role, content: message.content };
  });

  const result = await runOfflineChatPipeline({
    engine,
    schema,
    pageContext: args.pageContext,
    messages: pipelineMessages,
    lastUserPrompt,
    lastSql: args.pageContext.lastSql,
    lastError: args.pageContext.lastError,
    copy: args.copy,
    executeSql: args.executeSql,
    onPhase: (phase) => {
      args.progress?.report(STEP_BY_PHASE[phase]);
    },
  });

  return {
    assistantText: result.assistantText,
    generatedSql: result.generatedSql,
    clarification: result.clarification,
  };
}
