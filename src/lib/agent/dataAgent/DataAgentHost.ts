import type { ChatGeneratedDashboardBlock } from "$/types/chat.types";
import type { ColumnDetails } from "@/lib/agent/dataAgent/columnDetails/ColumnDetails";
import type { DetailedColumn } from "@/lib/agent/dataAgent/columnDetails/ColumnDetailsSql/ColumnDetailsSql";
import type { ColumnLabelList } from "@/lib/agent/dataAgent/columnLabels/ColumnLabelList";

/** How a query the agent ran for the user ended. */
export type DataAgentQueryOutcome =
  | {
      kind: "rows" | "empty";
      columns: ReadonlyArray<{ name: string; type: string }>;
      rowCount: number;
      /**
       * The first rows, only when the request asked for a preview. Only an
       * agent whose model runs on the user's device asks for one.
       */
      previewRows?: ReadonlyArray<readonly unknown[]>;
    }
  | { kind: "failed"; error: string };

/**
 * What the user submitted on a question card. `deferred` means the card is on
 * screen and the answer will arrive as the user's next chat message, which
 * is how the browser asks: the agent's turn ends instead of waiting.
 */
export type DataAgentUserAnswer =
  | { kind: "picked"; values: readonly string[] }
  | { kind: "typed"; text: string }
  | { kind: "dismissed" }
  | { kind: "deferred" };

/** How adding a dashboard block ended. */
export type DataAgentDashboardBlockOutcome =
  | { kind: "added_to_editor" }
  | { kind: "card_shown" }
  | { kind: "no_current" }
  | { kind: "not_found" }
  | { kind: "map_unavailable" }
  | { kind: "network_error" }
  | { kind: "stale" };

/** Which columns to read, and whether to list their labels. */
export type ReadColumnDetailsRequest = Readonly<{
  /** The dataset's table name in the SQL that runs. */
  tableName: string;
  columns: readonly DetailedColumn[];
  includesLabels: boolean;
  /** Aborts when the user stops the run, to cancel the queries. */
  signal?: AbortSignal;
}>;

/** The label lists of one dataset that need the user's agreement. */
export type ApproveColumnLabelsRequest = Readonly<{
  datasetId: string;
  datasetName: string;
  lists: readonly ColumnLabelList[];
  /** Aborts when the user stops the run, to close the prompt. */
  signal?: AbortSignal;
}>;

/**
 * Everything the data agent's tools need from the place they run: the browser
 * (Data Explorer, DuckDB-Wasm, question cards, consent prompts) or the eval
 * (DuckDB in Node and a simulated user). The agent itself never reads rows.
 */
export type DataAgentHost = {
  /**
   * Runs SQL (table names already resolved) and shows the result to the user
   * as a table or chart. Resolves with the result's shape, and with its first
   * rows only when `previewRowCount` asks for them.
   */
  showQuery: (
    request: Readonly<{
      sql: string;
      summary: string;
      chart?: string;
      /** Rows to return in `previewRows`. Omitted: return no rows. */
      previewRowCount?: number;
      /** Aborts when the user stops the run, to cancel the query. */
      signal?: AbortSignal;
    }>,
  ) => Promise<DataAgentQueryOutcome>;
  /**
   * Runs a read-only query locally and returns the first column's distinct
   * values, for value lookups. The values stay on this device unless a tool
   * decides to send a matched value to the model.
   */
  readColumnValues: (
    sql: string,
    signal?: AbortSignal,
  ) => Promise<string[] | { error: string }>;
  /** Shows a question card with options and waits for the user's answer. */
  askUser: (
    request: Readonly<{
      question: string;
      options: readonly string[];
      /**
       * What the screen shows for each option, in the same order, when it
       * differs from `options`. An answer still posts the option itself.
       */
      optionLabels?: readonly string[];
      isMulti: boolean;
      kind: "choice" | "values";
      /**
       * For a values card, the column the values come from, so the browser
       * can show its searchable list of stored values.
       */
      lookup?: Readonly<{
        listQuery: string;
        column: string;
        candidateValues: readonly string[];
      }>;
      /** Aborts when the user stops the run, to suppress late cards. */
      signal?: AbortSignal;
    }>,
  ) => Promise<DataAgentUserAnswer>;
  /**
   * Asks for consent before data values reach the model, when the values
   * call for it (for example they look like personal data). Resolves true
   * when the values may be sent.
   */
  approveValuesForModel: (
    request: Readonly<{
      values: readonly string[];
      reason: "matched_lookup" | "picked_lookup" | "query_filter";
      /** Aborts when the user stops the run, to close the prompt. */
      signal?: AbortSignal;
    }>,
  ) => Promise<boolean>;
  /**
   * Runs a dashboard chart's SQL on this device without showing it, so the
   * agent learns whether it works before anything is added. Returns the
   * result's shape, never rows. Absent on a host that cannot add to
   * dashboards.
   */
  checkQuery?: (
    sql: string,
    signal?: AbortSignal,
  ) => Promise<DataAgentQueryOutcome>;
  /**
   * Adds a valid block to the dashboard the agent named: unsaved into the
   * open editor, or as a card the user confirms. `dashboard` is the name as
   * the model wrote it, or "current". Absent on a host that cannot add to
   * dashboards.
   */
  addDashboardBlock?: (
    request: Readonly<{
      dashboard: string;
      block: ChatGeneratedDashboardBlock;
      /** Aborts when the user stops the run, before placing the block. */
      signal?: AbortSignal;
    }>,
  ) => Promise<DataAgentDashboardBlockOutcome>;
  /**
   * Reads what columns hold: counts, formats, and, when asked, the labels of
   * short text columns. Nothing it returns has left this device. Absent on a
   * host that cannot describe columns.
   */
  readColumnDetails?: (
    request: ReadColumnDetailsRequest,
  ) => Promise<ColumnDetails | { error: string }>;
  /**
   * Returns the names of the columns whose labels may reach the model,
   * asking the user about columns they have not agreed to yet. The lists
   * are exactly what would be sent. Absent on a host that cannot describe
   * columns.
   */
  approveColumnLabels?: (
    request: ApproveColumnLabelsRequest,
  ) => Promise<readonly string[]>;
  /**
   * Whether the user's agreement to share a column's labels still stands.
   * Read again before every model request, so a withdrawn list stops being
   * sent. Absent on a host that cannot describe columns.
   */
  isColumnShared?: (
    column: Readonly<{ datasetId: string; columnName: string }>,
  ) => boolean;
  /**
   * True when `text` is exactly a page placeholder (`<value 1>`) this host
   * restores before SQL runs. A lookup treats such a value as already
   * stored, since the value it stands for never reaches the model. Absent
   * for a host whose model sees no placeholders.
   */
  isHeldPlaceholder?: (text: string) => boolean;
};
