/**
 * Whose records a store holds: one person of one project. `person` is
 * undefined while nobody is signed in. Lists are then empty and writes are
 * refused.
 */
export type LocalOwner = {
  project: string;
  person: string | undefined;
};

/**
 * Where one record lives. A record that names a workspace belongs to that
 * workspace and disappears with it. Without a workspace, a read, list or
 * removal covers all of the owner's records, in every workspace.
 */
export type LocalScope = LocalOwner & { workspace?: string };

/** One stored record: its key and the value written under it. */
export type LocalRecord = { key: string; value: unknown };

/**
 * Keeps the bytes that a store of records refuses, for example a dataset's
 * file. The record holds the opaque ID returned by `put` instead.
 *
 * A crash, or a `remove` that fails after a change was saved, can leave bytes
 * that no record names. Only the file store can find those.
 */
export type LocalFileStore = {
  /** Saves the bytes and returns the ID to keep in the record. */
  put: (scope: Readonly<LocalScope>, bytes: Blob) => Promise<string>;
  /** Returns the bytes of an ID, or undefined when they are gone. */
  get: (
    scope: Readonly<LocalScope>,
    fileId: string,
  ) => Promise<Blob | undefined>;
  /** Deletes the bytes of an ID. Deleting absent bytes is not an error. */
  remove: (scope: Readonly<LocalScope>, fileId: string) => Promise<void>;
};

/**
 * Storage for records that never leave this computer. Each store is opened
 * for one owner and applies that scope itself: it refuses to write a scope
 * that names somebody else, and it never returns their records.
 *
 * An absent record reads as undefined. A rejected promise means that the
 * storage failed or refused the call, so callers can tell the two apart.
 */
export type LocalStore = {
  /** Who the store is open for. A live store changes it at sign-in. */
  readonly owner: Readonly<LocalOwner>;
  /** Present when the store refuses bytes and keeps file IDs instead. */
  readonly files?: LocalFileStore;
  /** Returns the value under a key, or undefined when there is none. */
  read: (scope: Readonly<LocalScope>, key: string) => Promise<unknown>;
  /**
   * Present when the store can answer without waiting, as a browser's local
   * storage can. Returns the current value, and the same object until the
   * record changes. Throws when the storage cannot be read.
   */
  readNow?: (scope: Readonly<LocalScope>, key: string) => unknown;
  /** Adds or replaces the value under a key. */
  write: (
    scope: Readonly<LocalScope>,
    key: string,
    value: unknown,
  ) => Promise<void>;
  /**
   * Replaces the value under a key with what `change` returns for the current
   * one, as one step: no other tab or window can change the record in
   * between. `change` gets undefined for an absent record. When it returns
   * undefined or throws, nothing is written. A store may call it again after a
   * conflict, so it must only compute.
   */
  update: (
    scope: Readonly<LocalScope>,
    key: string,
    change: (current: unknown) => unknown,
  ) => Promise<void>;
  /** Returns the records whose key starts with `prefix`, ordered by key. */
  list: (scope: Readonly<LocalScope>, prefix: string) => Promise<LocalRecord[]>;
  /** Deletes one record. Deleting an absent record is not an error. */
  remove: (scope: Readonly<LocalScope>, key: string) => Promise<void>;
  /** Deletes the records whose key starts with `prefix`. */
  removeAll: (scope: Readonly<LocalScope>, prefix: string) => Promise<void>;
};
