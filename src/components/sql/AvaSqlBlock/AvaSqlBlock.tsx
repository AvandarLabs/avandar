import { AvaSqlBlockInner } from "./AvaSqlBlockInner";
import { AvaSqlBlockWithHookCatalog } from "./AvaSqlBlockWithHookCatalog";
import type { SqlDisplayCatalog } from "@/components/sql/sql-helpers/sqlDisplay.types";
import type { ReactNode } from "react";

/** Inputs accepted by ava SQL block. */
export type AvaSqlBlockProps = {
  value: string;
  /**
   * Workspace catalog of datasets and columns used to recognize pill tokens.
   * When omitted, the catalog is read from `useSqlDisplayCatalog()`.
   */
  catalog?: SqlDisplayCatalog;
  readOnly?: boolean;
  /**
   * Called when the document text changes (whether typed by the user or
   * dispatched via a pill swap). Required to make the block editable;
   * ignored when `readOnly` is true.
   */
  onChange?: (nextSql: string) => void;
  /** Approximate minimum visible rows for the editable variant. */
  minRows?: number;
  /**
   * Out-of-scope column names. When non-empty, those names are rendered with
   * an error-styled pill (`.sqlPill--error`) and an inline notice is shown.
   * Only honored in the read-only HTML variant; the editable CodeMirror
   * path computes scope live (see {@link computeSqlScope}).
   */
  outOfScopeColumns?: readonly string[];
  className?: string;
  "data-testid"?: string;
};

/**
 * Render a SQL string with workspace dataset and column tokens replaced by
 * pills. Two render paths:
 *
 *   1. `readOnly` (default when no `onChange`): lightweight HTML using
 *      `buildSqlDisplaySegments`. Cheap for many instances in chat markdown.
 *   2. editable (`onChange` provided and `readOnly` is not `true`):
 *      delegates to `SqlEditor` which uses CodeMirror with the pill
 *      decoration extension. Pills are interactive in this path: a caret
 *      opens a Combobox to swap the underlying token, and out-of-scope
 *      column pills render in an error state.
 *
 * Data flow is strictly top-down: every change (typing, pill swap) flows
 * out through `onChange`. The caller is the source of truth for the SQL
 * string.
 */
export function AvaSqlBlock(props: AvaSqlBlockProps): ReactNode {
  if (props.catalog !== undefined) {
    return <AvaSqlBlockInner {...props} catalog={props.catalog} />;
  }
  return <AvaSqlBlockWithHookCatalog {...props} />;
}
