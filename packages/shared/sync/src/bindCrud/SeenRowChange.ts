import { makeObjectFromEntries } from "@avandar/utils";
import { BindCrudHelpers } from "@sync/src/bindCrud/BindCrudHelpers.ts";
import type {
  SyncBindingContext,
  SyncChange,
  SyncRow,
} from "@sync/src/bindCrud/bindCrud.types.ts";

/** A change of a row, with the row as the person saw it. */
type SeenRowChangeOptions = Readonly<{
  ctx: Readonly<Pick<SyncBindingContext, "primaryKey" | "tableName">>;
  from: SyncRow;
  onlyIfUnchanged?: boolean;
}>;

function _getKey({ ctx, from }: SeenRowChangeOptions): string {
  return BindCrudHelpers.assertSyncUuid({
    value: from[ctx.primaryKey],
    label: ctx.primaryKey,
    table: ctx.tableName,
  });
}

/** Picks the seen values of some columns. An empty column is null. */
function _pickSeenValues({
  from,
  columns,
}: Readonly<{ from: SyncRow; columns: readonly string[] }>): SyncRow {
  return makeObjectFromEntries(
    columns.map((column) => {
      const value = Object.hasOwn(from, column) ? from[column] : null;
      return [column, value ?? null] as const;
    }),
  );
}

/**
 * Builds the update of a row that a person saw as `from`. It names the seen
 * values of the columns in `data`, so that the server can notice a change by
 * somebody else and keep what it replaces. With `onlyIfUnchanged` it names
 * every column, and the server refuses the update if one is different now.
 */
function _makeUpdate(
  options: SeenRowChangeOptions & Readonly<{ data: SyncRow }>,
): SyncChange {
  const { ctx, from, data, onlyIfUnchanged } = options;
  const columns = Object.keys(onlyIfUnchanged ? from : data);
  return {
    table: ctx.tableName,
    key: _getKey(options),
    kind: "update",
    data,
    from: _pickSeenValues({ from, columns }),
    ...(onlyIfUnchanged ? { onlyIfUnchanged } : {}),
  };
}

/**
 * Builds the delete of a row that a person saw as `from`. It names the seen
 * value of every column, so that a change by somebody else is not lost.
 */
function _makeDelete(options: SeenRowChangeOptions): SyncChange {
  const { ctx, from, onlyIfUnchanged } = options;
  return {
    table: ctx.tableName,
    key: _getKey(options),
    kind: "delete",
    from: _pickSeenValues({ from, columns: Object.keys(from) }),
    ...(onlyIfUnchanged ? { onlyIfUnchanged } : {}),
  };
}

/** Builds the changes of a row as a person saw it. */
export const SeenRowChange = {
  /** Builds the change of an edit from the record that was seen. */
  makeUpdate: _makeUpdate,
  /** Builds the change of a delete from the record that was seen. */
  makeDelete: _makeDelete,
};
