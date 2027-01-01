import {
  isPlainObject,
  makeObjectFromEntries,
  pick,
  prop,
  propEq,
} from "@avandar/utils";
import {
  BindCrudHelpers,
  failSyncBind,
} from "@sync/src/bindCrud/BindCrudHelpers.ts";
import { isInsertable, isUpdatable } from "@sync/src/register/writePolicy.ts";
import type { Intention } from "@avandar/utils";
import type {
  SyncBindingContext,
  SyncChange,
  SyncRow,
} from "@sync/src/bindCrud/bindCrud.types.ts";
import type {
  CatalogColumn,
  CatalogTable,
} from "@sync/src/register/register.types.ts";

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
export function makeUpdateChange(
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
export function makeDeleteChange(options: SeenRowChangeOptions): SyncChange {
  const { ctx, from, onlyIfUnchanged } = options;
  return {
    table: ctx.tableName,
    key: _getKey(options),
    kind: "delete",
    from: _pickSeenValues({ from, columns: Object.keys(from) }),
    ...(onlyIfUnchanged ? { onlyIfUnchanged } : {}),
  };
}

/** The table in which the server keeps the values that a save replaced. */
const KEPT_VERSIONS_TABLE = "sync_replaced_versions";

/** The name under which the server keeps a whole deleted record. */
const WHOLE_RECORD = "$row";

/**
 * What a person can do with one record of a refused edit:
 *
 * - `saveAsCopy` is `copyAsNew`.
 * - `applyAgain` is an ordinary update of the record as it is now, with the
 *   values that they wrote.
 * - `correct` sends the refused edit itself again with corrected values. It is
 *   for an edit that creates the record, because there is no record to update,
 *   and edits of other records can wait for it.
 */
export type RefusedAction = "applyAgain" | "correct" | "saveAsCopy";

/** What a person wrote in one record of a refused edit, and can still use. */
export type RefusedDraft = Readonly<{
  /** Whether the edit creates the record or changes it. */
  kind: "insert" | "update";
  table: string;
  /** The ID of the record that the edit changes or creates. */
  key: string;
  /** The values that the person wrote. */
  data: SyncRow;
  /**
   * The whole record as the person left it. Null unless the server proved that
   * the record was deleted. Never fill it in for another reason, or with a part
   * of the record.
   */
  deletedRecord: SyncRow | null;
}>;

/**
 * A deleted record to save as a copy, from a `RefusedDraft` or a kept version.
 * Its columns have the names that the database gives them.
 */
export type CopyDraft = Pick<RefusedDraft, "table" | "deletedRecord"> &
  Readonly<{
    /** Keep it for each repeat of the same click, so that one copy is made. */
    intention: Intention;
  }>;

/** Reads and saves the stored rows of one table. */
export type ConflictRows = Readonly<{
  getById: (
    options: Readonly<{ id: string }>,
  ) => Promise<SyncRow | null | undefined>;
  insert: (
    options: Readonly<{ data: SyncRow; intention: Intention }>,
  ) => Promise<SyncRow>;
  update: (
    options: Readonly<{ from: SyncRow; data: SyncRow }>,
  ) => Promise<SyncRow>;
}>;

/** What an app says about its tables to `createConflictActions`. */
export type ConflictActionsConfig = Readonly<{
  /** Describes every table. Called when an action needs it, not before. */
  getTables: () => Promise<readonly CatalogTable[]>;
  /**
   * The tables of which one row is a whole record. A record of another table
   * is not copied, because a copy without its parts is broken.
   */
  copyableTables: readonly string[];
  getRows: (tableName: string) => ConflictRows;
  /**
   * The columns that publish a record or hold its link. They are neither
   * restored nor copied.
   */
  getPublicationColumns: (tableName: string) => readonly string[];
  /**
   * The columns that say who owns a record or may open it. They are not
   * restored. A copy keeps them, so that it is not open to more people than
   * the record was.
   */
  getAccessColumns: (tableName: string) => readonly string[];
  /** The values that the app itself gives to a new record, such as its owner. */
  getNewRecordValues?: (
    options: Readonly<{ table: CatalogTable; record: SyncRow }>,
  ) => Promise<SyncRow>;
}>;

/** What a person can do after a conflict. Each call is one click. */
export type ConflictActions = Readonly<{
  /**
   * Returns the record of a kept version as it is stored now, to show it beside
   * the kept value and to pass it to `restore`. Returns undefined if the person
   * cannot read the version or the record, and for a version of a record that
   * was deleted.
   */
  getRecord: (versionId: string) => Promise<SyncRow | undefined>;
  /**
   * Saves a kept value as a new edit, with all normal checks. `from` is the
   * stored record that the person saw beside it. If somebody changed the field
   * since, the kept value still wins, and the server keeps the value that the
   * person did not see. Rejects with a `SyncBindError` for anything but one
   * field of a record that the person can still open and change.
   */
  restore: (
    options: Readonly<{ versionId: string; from: SyncRow }>,
  ) => Promise<void>;
  /**
   * Saves a deleted record under a new ID and returns that ID. The copy has no
   * shares, link or publication, and the person who copies it is its author.
   * Rejects with a `SyncBindError` if the deletion was not proved, or if the
   * records of the table cannot be copied.
   */
  copyAsNew: (draft: CopyDraft) => Promise<string>;
  /**
   * Says what a person can do with one record of a refused edit. Only a record
   * that the server proved to be deleted can be copied. The list is empty for
   * one whose table cannot be copied: then only the text is left. Nothing is
   * sent before the person chooses.
   */
  getRefusedActions: (draft: RefusedDraft) => RefusedAction[];
}>;

/**
 * Turns a kept version of a whole deleted record into a draft to copy. Returns
 * undefined for every other version, such as one field or a list of records
 * that were deleted with their parent.
 *
 * @param version A stored row of `sync_replaced_versions`. Its `deletion_id` is
 *   the proof of the deletion.
 */
export function getDraftFromKeptRecord(
  version: SyncRow,
): Omit<CopyDraft, "intention"> | undefined {
  const { table_id: table, value } = version;
  return version.field_name === WHOLE_RECORD &&
    typeof version.deletion_id === "string" &&
    typeof table === "string" &&
    isPlainObject(value)
    ? { table, deletedRecord: value }
    : undefined;
}

function _findTable(
  options: Readonly<{ tables: readonly CatalogTable[]; name: unknown }>,
): CatalogTable {
  const { tables, name } = options;
  return (
    tables.find(propEq("name", name as string)) ??
    failSyncBind({
      code: "unsupported_operation",
      message: "The table of this record is not known.",
    })
  );
}

/** Checks that one field of a record can be restored, and returns its name. */
function _getRestorableField(
  options: Readonly<{
    config: ConflictActionsConfig;
    table: CatalogTable;
    version: SyncRow;
  }>,
): string {
  const { config, table, version } = options;
  const column = table.columns.find(
    propEq("name", version.field_name as string),
  );
  // Without a deletion the record still exists, and a new record with the same
  // ID is another one.
  if (column === undefined || version.deletion_id !== null) {
    return failSyncBind({
      code: "unsupported_operation",
      message: "Only one field of a record that still exists can be restored.",
      table: table.name,
    });
  }
  const protectedColumns = [
    ...config.getPublicationColumns(table.name),
    ...config.getAccessColumns(table.name),
  ];
  if (!isUpdatable(column) || protectedColumns.includes(column.name)) {
    return failSyncBind({
      code: "unsupported_operation",
      message: `${column.name} cannot be restored.`,
      table: table.name,
    });
  }
  return column.name;
}

function _getRefusedActions(
  options: Readonly<{ config: ConflictActionsConfig; draft: RefusedDraft }>,
): RefusedAction[] {
  const { config, draft } = options;
  if (draft.deletedRecord !== null) {
    return config.copyableTables.includes(draft.table) ? ["saveAsCopy"] : [];
  }
  return draft.kind === "insert" ? ["correct"] : ["applyAgain"];
}

async function _getRecord(
  options: Readonly<{ config: ConflictActionsConfig; versionId: string }>,
): Promise<SyncRow | undefined> {
  const { config, versionId } = options;
  const version = await config
    .getRows(KEPT_VERSIONS_TABLE)
    .getById({ id: versionId });
  // A new record with the ID of a deleted one is another record.
  if (!version || version.deletion_id !== null) {
    return undefined;
  }
  const table = (await config.getTables()).find(
    propEq("name", version.table_id as string),
  );
  const record =
    table &&
    (await config
      .getRows(table.name)
      .getById({ id: String(version.row_id) }));
  return record ?? undefined;
}

async function _restore(
  options: Readonly<{
    config: ConflictActionsConfig;
    versionId: string;
    from: SyncRow;
  }>,
): Promise<void> {
  const { config, versionId, from } = options;
  const version = await config
    .getRows(KEPT_VERSIONS_TABLE)
    .getById({ id: versionId });
  if (!version) {
    return failSyncBind({
      code: "invalid_input",
      message: "This version cannot be read any more.",
      table: KEPT_VERSIONS_TABLE,
    });
  }
  const tables = await config.getTables();
  const table = _findTable({ tables, name: version.table_id });
  const field = _getRestorableField({ config, table, version });
  if (from[table.primaryKey] !== version.row_id) {
    return failSyncBind({
      code: "invalid_input",
      message: "This version belongs to another record.",
      table: table.name,
    });
  }
  // The record is not read again here. That would hide a change that came
  // after the person looked at it.
  await config
    .getRows(table.name)
    .update({ from, data: { [field]: version.value } });
}

/** Whether a new record gets its own value, such as its author or its time. */
function _isSetForNewRecord(column: CatalogColumn): boolean {
  const kind = column.defaultValue?.kind;
  return kind !== undefined && kind !== "literal";
}

async function _copyAsNew(
  options: Readonly<{ config: ConflictActionsConfig; draft: CopyDraft }>,
): Promise<string> {
  const { config, draft } = options;
  const { deletedRecord: record, intention } = draft;
  if (record === null) {
    return failSyncBind({
      code: "unsupported_operation",
      message: "Only a record that was deleted can be copied.",
      table: draft.table,
    });
  }
  if (!config.copyableTables.includes(draft.table)) {
    return failSyncBind({
      code: "unsupported_operation",
      message: "A record of this table cannot be copied.",
      table: draft.table,
    });
  }
  const table = _findTable({
    tables: await config.getTables(),
    name: draft.table,
  });
  const publicationColumns = config.getPublicationColumns(table.name);
  const copied = table.columns
    .filter((column) => {
      return (
        isInsertable(column) &&
        column.name !== table.primaryKey &&
        !publicationColumns.includes(column.name) &&
        !_isSetForNewRecord(column) &&
        Object.hasOwn(record, column.name)
      );
    })
    .map(prop("name"));
  await config.getRows(table.name).insert({
    data: {
      ...pick(record, copied),
      ...(await config.getNewRecordValues?.({ table, record })),
      [table.primaryKey]: intention.recordId,
    },
    intention,
  });
  return intention.recordId;
}

/**
 * Creates what a person can do after a conflict, for any table of the app. Each
 * action is an ordinary save, so the server checks it like any other edit.
 */
export function createConflictActions(
  config: ConflictActionsConfig,
): ConflictActions {
  return {
    getRecord: (versionId) => {
      return _getRecord({ config, versionId });
    },
    restore: ({ versionId, from }) => {
      return _restore({ config, versionId, from });
    },
    copyAsNew: (draft) => {
      return _copyAsNew({ config, draft });
    },
    getRefusedActions: (draft) => {
      return _getRefusedActions({ config, draft });
    },
  };
}
