import { pick, prop, propEq } from "@avandar/utils";
import { failSyncBind } from "@sync/src/bindCrud/BindCrudHelpers.ts";
import { WritePolicy } from "@sync/src/register/WritePolicy.ts";
import type { SyncRow } from "@sync/src/bindCrud/bindCrud.types.ts";
import type {
  ConflictActions,
  ConflictActionsConfig,
  CopyDraft,
  RefusedAction,
  RefusedDraft,
} from "@sync/src/conflicts/conflicts.types.ts";
import type {
  CatalogColumn,
  CatalogTable,
} from "@sync/src/register/register.types.ts";

/** The table in which the server keeps the values that a save replaced. */
const KEPT_VERSIONS_TABLE = "sync_replaced_versions";

function _findTable(
  options: Readonly<{ tables: readonly CatalogTable[]; name: unknown }>,
): CatalogTable {
  const { tables, name } = options;
  return (
    tables.find(propEq("name", String(name))) ??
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
  const column = table.columns.find(propEq("name", String(version.field_name)));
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
  if (
    !WritePolicy.isUpdatable(column) ||
    protectedColumns.includes(column.name)
  ) {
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
    propEq("name", String(version.table_id)),
  );
  const record =
    table &&
    (await config.getRows(table.name).getById({ id: String(version.row_id) }));
  return record;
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
        WritePolicy.isInsertable(column) &&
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
