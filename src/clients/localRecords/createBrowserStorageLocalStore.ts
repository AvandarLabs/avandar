import { LocalStoreError } from "@avandar/sync";
import type { LocalScope, LocalStore } from "@avandar/sync";

/**
 * Names the only project whose records a browser holds. Its storage belongs to
 * one web address, which serves one project.
 */
export const BROWSER_PROJECT = "browser";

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
export const CHAT_RECORD_KINDS = Object.keys(STORAGE_NAMES) as ChatRecordKind[];

function _throwUnknownRecord(): never {
  throw new LocalStoreError({
    code: "unknown_record_type",
    message: "Browser storage has no name for this kind of record.",
  });
}

/** Splits a key or a prefix, `<kind>/<row ID>`, into its names and row ID. */
function _getNamesFromKey(options: {
  scope: Readonly<LocalScope>;
  key: string;
}): { kind: string; rowId: string; names: StorageNames } {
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

function _makeStorageNameFromKey(options: {
  scope: Readonly<LocalScope>;
  key: string;
}): string {
  const { rowId, names } = _getNamesFromKey(options);
  const { namedRows = {}, rowPrefix } = names;
  return (
    namedRows[rowId] ??
    (rowPrefix === undefined ? _throwUnknownRecord() : `${rowPrefix}${rowId}`)
  );
}

/** Returns the row IDs that a list of storage names holds for one kind. */
function _getRowIdsFromStorageNames(options: {
  storageNames: readonly string[];
  names: StorageNames;
}): string[] {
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

/**
 * Returns the value that stored text describes. Text that is not JSON is
 * returned as it is, so its reader rejects it like any malformed record.
 */
function _parseStoredText(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

/**
 * Returns the error for a write that the browser refused. The browser's own
 * error quotes the storage name, which holds the IDs of a person and a
 * workspace, so only the kind of failure reaches callers that log it.
 */
function _makeRefusalFromStorageError(error: unknown): Error {
  const reason =
    error instanceof DOMException || error instanceof Error
      ? error.name
      : "unknown reason";
  return new Error(`Browser storage refused a record: ${reason}.`);
}

/**
 * Creates the web app's store of chats and unsent drafts, over the browser's
 * local storage and open for one person. `LocalRecordCaches` opens it.
 *
 * The person stays the same for the life of the store. A chat that is saved
 * while somebody else signs in is therefore still saved for its own author.
 */
export function createBrowserStorageLocalStore(
  options: Readonly<{ person: string }>,
): LocalStore {
  const owner = { project: BROWSER_PROJECT, person: options.person };
  const parsed = new Map<string, { text: string; value: unknown }>();
  const isOwner = (scope: Readonly<LocalScope>): boolean => {
    return scope.project === owner.project && scope.person === owner.person;
  };
  const assertOwner = (scope: Readonly<LocalScope>): void => {
    if (!isOwner(scope)) {
      throw new LocalStoreError({
        code: "wrong_person",
        message: "This store is open for somebody else.",
      });
    }
  };
  // Declared as a store so that the inventory of data access finds every call
  // to local storage behind one.
  const store: LocalStore = {
    owner,
    readNow: (scope, key) => {
      if (!isOwner(scope)) {
        return undefined;
      }
      const name = _makeStorageNameFromKey({ scope, key });
      const text = window.localStorage.getItem(name);
      if (text === null) {
        parsed.delete(name);
        return undefined;
      }
      const known = parsed.get(name);
      if (known?.text === text) {
        return known.value;
      }
      const value = _parseStoredText(text);
      parsed.set(name, { text, value });
      return value;
    },
    read: async (scope, key) => {
      return store.readNow?.(scope, key);
    },
    write: (scope, key, value) => {
      return store.update(scope, key, () => {
        return value;
      });
    },
    update: async (scope, key, change) => {
      assertOwner(scope);
      const value = change(store.readNow?.(scope, key));
      if (value === undefined) {
        return;
      }
      const name = _makeStorageNameFromKey({ scope, key });
      const text = JSON.stringify(value);
      try {
        window.localStorage.setItem(name, text);
      } catch (error) {
        throw _makeRefusalFromStorageError(error);
      }
      parsed.set(name, { text, value });
    },
    list: async (scope, prefix) => {
      if (!isOwner(scope)) {
        return [];
      }
      const { kind, rowId, names } = _getNamesFromKey({ scope, key: prefix });
      return _getRowIdsFromStorageNames({
        storageNames: Object.keys(window.localStorage),
        names,
      })
        .filter((id) => {
          return id.startsWith(rowId);
        })
        .sort()
        .map((id) => {
          const key = `${kind}/${id}`;
          return { key, value: store.readNow?.(scope, key) };
        });
    },
    remove: async (scope, key) => {
      assertOwner(scope);
      const name = _makeStorageNameFromKey({ scope, key });
      window.localStorage.removeItem(name);
      parsed.delete(name);
    },
    removeAll: async (scope, prefix) => {
      assertOwner(scope);
      const records = await store.list(scope, prefix);
      records.forEach(({ key }) => {
        window.localStorage.removeItem(_makeStorageNameFromKey({ scope, key }));
      });
    },
  };
  return store;
}
