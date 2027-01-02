import type { Intention } from "@avandar/utils";
import type { SyncRow } from "@sync/src/bindCrud/bindCrud.types.ts";
import type { CatalogTable } from "@sync/src/register/register.types.ts";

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
  /** The values that the app itself gives a new record, such as its owner. */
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
