import type { ChatPageContext } from "$/models/chat/ChatPageContext/ChatPageContext.ts";
import type { ChatResponse } from "$/models/chat/ChatResponse/ChatResponse.ts";
import type { ColumnCodes } from "$/models/dataDictionaries/ColumnCodes/ColumnCodes.ts";
import type { ChatClarifyRequest } from "$/types/chat.types.ts";

/** Compact schema slice sent to offline prompts. */
export type OfflineChatSchemaDataset = {
  id: string;
  name: string;
};

/** Public type for offline chat schema column. */
export type OfflineChatSchemaColumn = {
  dataset_id: string;
  name: string;
  data_type: string;
  /** The column's code list. Absent without a dictionary or in an old cache. */
  codes?: ColumnCodes.Context;
};

/** Public type for offline chat schema concept. */
export type OfflineChatSchemaConcept = {
  id: string;
  name: string;
};

/** Public type for offline chat schema concept attribute. */
export type OfflineChatSchemaConceptAttribute = {
  /** The field's id. Absent in an older cache, which lists the bare name. */
  id?: string;
  concept_id: string;
  name: string;
  /** True for a field that keeps every value. Absent in an older cache. */
  is_array?: boolean;
  /** The period of a per-period field. Absent in an older cache. */
  bucket_grain?: string | null;
  /** The type of one value, or of each period's. Absent in an older cache. */
  data_type?: string;
};

/** Public type for offline chat schema concept status. */
export type OfflineChatSchemaConceptStatus = {
  concept_id: string;
  name: string;
  position: number;
};

/** Public type for offline chat schema. */
export type OfflineChatSchema = {
  datasets: readonly OfflineChatSchemaDataset[];
  columns: readonly OfflineChatSchemaColumn[];
  concepts?: readonly OfflineChatSchemaConcept[];
  conceptAttributes?: readonly OfflineChatSchemaConceptAttribute[];
  conceptStatuses?: readonly OfflineChatSchemaConceptStatus[];
};

/** Public type for offline chat message. */
export type OfflineChatMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

/** Public type for offline chat completion request. */
export type OfflineChatCompletionRequest = {
  messages: readonly OfflineChatMessage[];
  maxTokens: number;
  onToken?: (delta: string) => void;
  /** Called with true when a model starts to load, and false when it ends. */
  onLoadingChange?: (isLoading: boolean) => void;
};

/** What the offline chat pipeline is doing, for the caller to word. */
export type OfflineChatPhase =
  | "replying"
  | "understanding-question"
  | "writing-query"
  | "running-query"
  | "fixing-query";

/** Translated copy emitted by the offline chat pipeline. */
export type OfflineChatPipelineCopy = {
  noSql: string;
  metadataQuery: string;
};

/** Pluggable local LLM backend (WebLLM in prod, mock in tests). */
export type OfflineChatEngine = {
  preload: () => Promise<void>;
  complete: (request: OfflineChatCompletionRequest) => Promise<string>;
  unload: () => Promise<void>;
};

/** Result returned by offline analyze. */
export type OfflineAnalyzeResult = {
  summary: string;
  proceed: boolean;
  /**
   * Valid workspace dataset alias or id from analyze JSON when the model
   * obeys.
   */
  tableName?: string;
  clarifyQuestion?: string;
  clarifyOptions?: string[];
};

/** Public type for offline chat pipeline args. */
export type OfflineChatPipelineArgs = {
  engine: OfflineChatEngine;
  schema: OfflineChatSchema;
  pageContext: ChatPageContext.T;
  messages: readonly OfflineChatMessage[];
  lastUserPrompt: string;
  lastSql?: string;
  lastError?: string;
  copy: OfflineChatPipelineCopy;
  executeSql?: (
    sql: string,
  ) => Promise<{ ok: true } | { ok: false; error: string }>;
  /** Called when the work of each phase starts. */
  onPhase?: (phase: OfflineChatPhase) => void;
};

/** Result returned by offline chat pipeline. */
export type OfflineChatPipelineResult = {
  assistantText: string;
  generatedSql?: ChatResponse.GeneratedSql;
  clarification?: ChatClarifyRequest;
};

/** Result returned by offline chat turn. */
export type OfflineChatTurnResult = {
  assistantText: string;
  generatedSql?: ChatResponse.GeneratedSql;
  clarification?: ChatClarifyRequest;
};

/**
 * The chat runtime mode chosen by `resolveChatRuntimeMode`, based on the
 * user's offline mode choice, connectivity, whether the offline models are
 * downloaded, and whether the cloud request failed:
 * - `cloud`: use the normal server-backed chat. The default when online, and
 *   the only non-erroring choice when offline without the offline models.
 * - `local`: run the whole turn on the device with the offline models.
 *   Chosen when offline mode is on, or when the device is offline and the
 *   offline models are downloaded.
 * - `offer_local_fallback`: online, but the cloud request just failed and the
 *   offline models are downloaded, so offer to answer with them instead.
 */
export type ChatRuntimeMode =
  | { kind: "cloud" }
  | { kind: "local" }
  | { kind: "offer_local_fallback" };
