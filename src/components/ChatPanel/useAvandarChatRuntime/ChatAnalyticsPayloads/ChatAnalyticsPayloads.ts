import { excludeUndefinedShallow } from "@avandar/utils";
import type {
  AnalyticsApp,
  AnalyticsEventPayloads,
} from "$/analytics/AnalyticsEvents/AnalyticsEvents.types";
import type { ChatPageContext } from "$/models/chat/ChatPageContext/ChatPageContext";
import type { ChatGeneratedDataPageBlock } from "$/types/chat.types";
import type { ChatRuntimeMode } from "$/types/offlineChat.types";
import type { DataPageEditorAppState } from "@/views/DataPagesApp/DataPageEditorStateManager/DataPageEditorStateManager";

type FromMessageOptions = {
  /** The message as the model reads it, with mentions named. */
  content: string;
  pageContext: ChatPageContext.T;
  runtimeMode: ChatRuntimeMode;
  /** Gadgets the message mentions. Counted, never named. */
  mentionCount?: number;
  /** Gadgets attached to the chat. Counted, never named. */
  attachedCount?: number;
};

function _fromMessage(
  options: Readonly<FromMessageOptions>,
): AnalyticsEventPayloads["chat.message_sent"] {
  return excludeUndefinedShallow({
    promptChars: options.content.length,
    pageApp: options.pageContext.app,
    runtimeMode: options.runtimeMode.kind === "local" ? "local" : "cloud",
    hasOpenDataset: options.pageContext.openDatasetId !== undefined,
    mentionCount: options.mentionCount,
    attachedCount: options.attachedCount,
  });
}

function _fromSql(sql: string): AnalyticsEventPayloads["chat.sql_generated"] {
  return { sqlChars: sql.length };
}

/** The analytics app for each chat page app that has one. */
const ANALYTICS_APP_BY_PAGE_APP: Partial<
  Record<ChatPageContext.ChatApp, AnalyticsApp>
> = {
  "data-explorer": "data_explorer",
  data_pages: "data_pages",
  "data-sources": "data_sources",
};

/** The page's app as chat analytics record it, or none. */
function _toAnalyticsApp(
  pageContext: Readonly<Pick<ChatPageContext.T, "app">>,
): AnalyticsApp | undefined {
  return ANALYTICS_APP_BY_PAGE_APP[pageContext.app];
}

/**
 * A block that reached a data page. `blockCountAfter` is set when the
 * editor state is given and the editor shows that data page.
 */
function _fromDataPageBlock(
  options: Readonly<{
    block: ChatGeneratedDataPageBlock;
    dataPageId: string | undefined;
    editorState?: Pick<
      DataPageEditorAppState,
      "activeDataPageId" | "editorData"
    >;
  }>,
): AnalyticsEventPayloads["data_page.block_added_via_chat"] {
  const { dataPageId, editorState } = options;
  const editorData =
    editorState && dataPageId === editorState.activeDataPageId
      ? editorState.editorData
      : undefined;
  const blockCountAfter = editorData
    ? editorData.content.length + 1
    : undefined;

  return excludeUndefinedShallow({
    blockKind: options.block.kind,
    vizType:
      options.block.kind === "DataViz" ? options.block.vizType : undefined,
    dataPageId: dataPageId || undefined,
    blockCountAfter,
  });
}

/** Privacy-safe payload builders for browser chat analytics. */
export const ChatAnalyticsPayloads = {
  /** From message exposed by `ChatAnalyticsPayloads`. */
  fromMessage: _fromMessage,
  /** From SQL exposed by `ChatAnalyticsPayloads`. */
  fromSql: _fromSql,
  /** From data page block exposed by `ChatAnalyticsPayloads`. */
  fromDataPageBlock: _fromDataPageBlock,
  /** Converts the input to analytics app. */
  toAnalyticsApp: _toAnalyticsApp,
};
