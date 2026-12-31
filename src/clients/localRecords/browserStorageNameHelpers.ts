import { LocalStoreError } from "@avandar/sync";
import { objectKeys } from "@avandar/utils";
import type { LocalScope } from "@avandar/sync";

/** The names in local storage of one kind of record, in one workspace. */
type StorageNames = {
  /** The names of rows that do not follow `rowPrefix`, by row ID. */
  namedRows?: Record<string, string>;
  /** What the name of every other row starts with. Its row ID follows. */
  rowPrefix?: string;
};

type StorageOwner = { person: string; workspace: string };

/**
 * Where local storage keeps each kind of record. Chats already use these
 * names, so changing one hides what people have stored under it.
 *
 * A `legacy` row is the only chat a person had in a workspace before chats
 * had a list.
 */
const STORAGE_NAMES = {
  AgentDashboardCards: ({ person, workspace }: StorageOwner): StorageNames => {
    return { rowPrefix: `ava.chat.dashboardCards.${workspace}.${person}.` };
  },
  CaseActivityDraft: ({ person, workspace }: StorageOwner): StorageNames => {
    return { rowPrefix: `ava:case-activity-draft:${person}:${workspace}:` };
  },
  ChatContextTray: ({ person, workspace }: StorageOwner): StorageNames => {
    return {
      namedRows: { legacy: `ava.chat.context.${workspace}.${person}` },
      rowPrefix: `ava.chat.tray.${workspace}.${person}.`,
    };
  },
  ChatSessionIndex: ({ person, workspace }: StorageOwner): StorageNames => {
    return {
      namedRows: { index: `ava.chat.sessions.${workspace}.${person}` },
    };
  },
  ChatThread: ({ person, workspace }: StorageOwner): StorageNames => {
    const legacyName = `ava.chat.thread.${workspace}.${person}`;
    return {
      namedRows: { legacy: legacyName },
      rowPrefix: `${legacyName}.`,
    };
  },
};

/** A kind of chat or draft record. It starts the key of each of its rows. */
export type ChatRecordKind = keyof typeof STORAGE_NAMES;

/** Every kind of chat and draft record, for loading all of them. */
export const CHAT_RECORD_KINDS = objectKeys(STORAGE_NAMES);

function _throwUnknownRecord(): never {
  throw new LocalStoreError({
    code: "unknown_record_type",
    message: "Browser storage has no name for this kind of record.",
  });
}

/** Splits a key or a prefix, `<kind>/<row ID>`, into its names and row ID. */
export function getNamesFromKey(
  options: Readonly<{ scope: Readonly<LocalScope>; key: string }>,
): { kind: string; rowId: string; names: StorageNames } {
  const { scope, key } = options;
  const { person, workspace } = scope;
  const slashIndex = key.indexOf("/");
  const kind = key.slice(0, slashIndex);
  if (!Object.hasOwn(STORAGE_NAMES, kind)) {
    return _throwUnknownRecord();
  }
  if (person === undefined || workspace === undefined) {
    throw new LocalStoreError({
      code: "unsupported_operation",
      message: "Records in browser storage are named by person and workspace.",
    });
  }
  return {
    kind,
    rowId: key.slice(slashIndex + 1),
    names: STORAGE_NAMES[kind as ChatRecordKind]({ person, workspace }),
  };
}

/** Returns the name in local storage of the record with this key. */
export function makeStorageNameFromKey(
  options: Readonly<{ scope: Readonly<LocalScope>; key: string }>,
): string {
  const { rowId, names } = getNamesFromKey(options);
  const { namedRows = {}, rowPrefix } = names;
  return (
    namedRows[rowId] ??
    (rowPrefix === undefined ? _throwUnknownRecord() : `${rowPrefix}${rowId}`)
  );
}

/** Returns the row IDs that a list of storage names holds for one kind. */
export function getRowIdsFromStorageNames(
  options: Readonly<{
    storageNames: readonly string[];
    names: StorageNames;
  }>,
): string[] {
  const { storageNames, names } = options;
  const { namedRows = {}, rowPrefix } = names;
  const namedRowIds = Object.keys(namedRows).filter((rowId) => {
    return storageNames.includes(namedRows[rowId] ?? "");
  });
  const otherRowIds =
    rowPrefix === undefined
      ? []
      : storageNames
          .filter((name) => {
            return name.startsWith(rowPrefix);
          })
          .map((name) => {
            return name.slice(rowPrefix.length);
          });
  return [...namedRowIds, ...otherRowIds];
}
