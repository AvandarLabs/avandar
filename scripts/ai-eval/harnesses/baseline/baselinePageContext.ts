import type { ChatGeneratedDataPageBlock } from "$/types/chat.types";
import type { EvalQuestion } from "../../EvalQuestion";

/** Today's chat page context for the Data Explorer. */
export type ExplorerContext = {
  app: "data-explorer";
  openDatasetId?: string;
  lastSql?: string;
  lastResultColumns?: Array<{ name: string; dataType: string }>;
  lastError?: string;
};

/** The page contexts today's chat reads, as the baseline sends them. */
export type BaselinePageContext =
  | ExplorerContext
  | { app: "data_pages"; dataPageId?: string }
  | { app: "other" };

/** What today's app does with a data page block on the current page. */
export type BaselineBlockOutcome =
  | { kind: "editor_write"; dataPageId: string }
  | { kind: "explorer_chart" }
  | { kind: "data_page_only" }
  | { kind: "dropped" };

function _toExplorerContext(
  pageContext: NonNullable<EvalQuestion["pageContext"]>,
): ExplorerContext {
  const { dataset, explorer } = pageContext;
  return {
    app: "data-explorer",
    ...(dataset ? { openDatasetId: dataset.id } : {}),
    ...(explorer?.sql ? { lastSql: explorer.sql } : {}),
    ...(explorer?.resultColumns.length
      ? {
          lastResultColumns: explorer.resultColumns.map((column) => {
            return { ...column };
          }),
        }
      : {}),
  };
}

/**
 * Today's chat page context for a question's screen. The Data Explorer
 * sends its dataset and query. A data page question elsewhere, or a Try
 * again of one, sends the data pages app with the open editor's id, or
 * `other`, as the app does.
 * Other questions on other screens return undefined and keep the context
 * the conversation built, so archived page runs stay comparable: today's
 * chat sees no tiles, maps, or case types.
 */
export function toBaselinePageContext(
  question: EvalQuestion,
): BaselinePageContext | undefined {
  const { pageContext } = question;
  if (pageContext?.app === "data-explorer") {
    return _toExplorerContext(pageContext);
  }
  // A Try again copy of a data page question keeps its data pages, so it
  // reads as a data page question here too.
  if (question.category !== "data_pages" && question.dataPages === undefined) {
    return undefined;
  }
  if (question.openEditorDataPageId) {
    return { app: "data_pages", dataPageId: question.openEditorDataPageId };
  }
  return pageContext?.app === "data_page" || pageContext?.app === "data_pages"
    ? { app: "data_pages" }
    : { app: "other" };
}

/**
 * What today's app does with a data page block: adds it to the open
 * editor (`shouldQueueDataPageBlock`), runs a chart in the Data Explorer
 * (`dataPageBlockToExplorerResponse`), answers a text block there with the
 * data-page-only reply, and drops it on any page without an open editor.
 */
export function getBaselineBlockOutcome(
  context: BaselinePageContext,
  block: ChatGeneratedDataPageBlock,
): BaselineBlockOutcome {
  if (context.app === "data_pages" && context.dataPageId) {
    return { kind: "editor_write", dataPageId: context.dataPageId };
  }
  if (context.app === "data-explorer") {
    return block.kind === "DataViz"
      ? { kind: "explorer_chart" }
      : { kind: "data_page_only" };
  }
  return { kind: "dropped" };
}
