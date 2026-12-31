import { LocalStoreError } from "@avandar/sync";
import { constant } from "@avandar/utils";
import {
  getNamesFromKey,
  getRowIdsFromStorageNames,
  makeStorageNameFromKey,
} from "@/clients/localRecords/browserStorageNameHelpers";
import { isOwner } from "@/clients/localRecords/dexieLocalTableHelpers";
import type { LocalScope, LocalStore } from "@avandar/sync";

/**
 * Names the only project whose records a browser holds. Its storage belongs to
 * one web address, which serves one project.
 */
export const BROWSER_PROJECT = "browser";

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
// oxlint-disable-next-line avandar/function-length -- one declared store
export function createBrowserStorageLocalStore(person: string): LocalStore {
  const owner = { project: BROWSER_PROJECT, person };
  const parsed = new Map<string, { text: string; value: unknown }>();
  const assertOwner = (scope: Readonly<LocalScope>): void => {
    if (!isOwner({ owner, scope })) {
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
      if (!isOwner({ owner, scope })) {
        return undefined;
      }
      const name = makeStorageNameFromKey({ scope, key });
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
      return store.update(scope, key, constant(value));
    },
    update: async (scope, key, change) => {
      assertOwner(scope);
      const value = change(store.readNow?.(scope, key));
      if (value === undefined) {
        return;
      }
      const name = makeStorageNameFromKey({ scope, key });
      const text = JSON.stringify(value);
      try {
        window.localStorage.setItem(name, text);
      } catch (error) {
        throw _makeRefusalFromStorageError(error);
      }
      parsed.set(name, { text, value });
    },
    list: async (scope, prefix) => {
      if (!isOwner({ owner, scope })) {
        return [];
      }
      const { kind, rowId, names } = getNamesFromKey({ scope, key: prefix });
      return getRowIdsFromStorageNames({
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
      const name = makeStorageNameFromKey({ scope, key });
      window.localStorage.removeItem(name);
      parsed.delete(name);
    },
    removeAll: async (scope, prefix) => {
      assertOwner(scope);
      const records = await store.list(scope, prefix);
      records.forEach(({ key }) => {
        window.localStorage.removeItem(makeStorageNameFromKey({ scope, key }));
      });
    },
  };
  return store;
}
