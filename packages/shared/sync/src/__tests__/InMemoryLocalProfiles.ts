import { LocalStoreError } from "@sync/src/LocalStoreError.ts";
/**
 * In-memory local storage with the rules of the desktop's SQLite files, shared
 * by the tests of `createLocalCrudClient` and of the app's local clients.
 */
import { vi } from "vitest";
import type {
  LocalFileStore,
  LocalOwner,
  LocalRecord,
  LocalScope,
  LocalStore,
} from "@sync/src/LocalStore.types.ts";
import type { Mock } from "vitest";

/** One SQLite file: the JSON text of each record, by key. */
type InMemoryFile = Map<string, string>;

/** The files of every profile on one computer. They outlive any one store. */
export type InMemoryLocalProfiles = {
  /**
   * Opens the store of one owner over the files that already exist. The first
   * store of a person creates their profile, with an account file and a file
   * for each workspace of the computer.
   */
  openStore: (
    owner: Readonly<LocalOwner>,
    options?: Readonly<{ files?: LocalFileStore }>,
  ) => LocalStore;
  /** Deletes the folder of one workspace. It is then an unknown workspace. */
  removeWorkspace: (owner: Readonly<LocalOwner>, workspace: string) => void;
  /** Returns every stored value, of any owner, ordered by key. */
  allRecords: () => LocalRecord[];
  /** Returns the text on disk, to prove what was never stored. */
  storedText: () => string;
};

/** An in-memory file store and the bytes it holds. */
export type InMemoryFileStore = { files: LocalFileStore; ids: () => string[] };

function _refuseBytes(value: unknown): void {
  if (
    value instanceof Blob ||
    value instanceof ArrayBuffer ||
    ArrayBuffer.isView(value)
  ) {
    throw new LocalStoreError({
      code: "bytes_refused",
      message: "Local records do not hold bytes.",
    });
  }
  if (typeof value === "object" && value !== null) {
    Object.values(value).forEach(_refuseBytes);
  }
}

function _profileKey(owner: Readonly<LocalOwner>): string {
  return JSON.stringify([owner.project, owner.person]);
}

/** One profile holds an account file and a file for each workspace. */
type InMemoryProfile = Map<string, InMemoryFile>;

const ACCOUNT_FILE = "";

function _openProfile(options: {
  profiles: Map<string, InMemoryProfile>;
  owner: Readonly<LocalOwner>;
  workspaces: readonly string[];
}): InMemoryProfile {
  const { profiles, owner, workspaces } = options;
  if (owner.person === undefined) {
    return new Map();
  }
  const key = _profileKey(owner);
  const profile: InMemoryProfile =
    profiles.get(key) ??
    new Map(
      [ACCOUNT_FILE, ...workspaces].map((name): [string, InMemoryFile] => {
        return [name, new Map()];
      }),
    );
  profiles.set(key, profile);
  return profile;
}

/** Returns the file a scope names: a workspace's, or else the account's. */
function _getFile(
  options: Readonly<{ profile: InMemoryProfile; scope: Readonly<LocalScope> }>,
): InMemoryFile {
  const { profile, scope } = options;
  const file = profile.get(scope.workspace ?? ACCOUNT_FILE);
  if (!file) {
    throw new LocalStoreError({
      code: "unknown_workspace",
      message: "The workspace has no file in the open profile.",
    });
  }
  return file;
}

/** Returns the file of one workspace, or every file without a workspace. */
function _getFiles(
  options: Readonly<{ profile: InMemoryProfile; scope: Readonly<LocalScope> }>,
): InMemoryFile[] {
  return options.scope.workspace === undefined
    ? [...options.profile.values()]
    : [_getFile(options)];
}

function _listFromFiles(
  options: Readonly<{ files: readonly InMemoryFile[]; prefix: string }>,
): LocalRecord[] {
  return options.files
    .flatMap((file) => {
      return [...file.entries()];
    })
    .filter(([key]) => {
      return key.startsWith(options.prefix);
    })
    .map(([key, text]) => {
      return { key, value: JSON.parse(text) as unknown };
    })
    .sort((left, right) => {
      return left.key < right.key ? -1 : 1;
    });
}

type ProfileAccess = {
  profile: InMemoryProfile;
  /** Returns the files of a scope, and none for somebody else's. */
  getFiles: (scope: Readonly<LocalScope>) => InMemoryFile[];
  /** Throws unless the scope belongs to the person the store is open for. */
  assertOwner: (scope: Readonly<LocalScope>) => void;
};

function _createAccess(
  options: Readonly<{
    profile: InMemoryProfile;
    owner: Readonly<LocalOwner>;
  }>,
): ProfileAccess {
  const { profile, owner } = options;
  const isOwner = (scope: Readonly<LocalScope>) => {
    return (
      owner.person !== undefined &&
      scope.project === owner.project &&
      scope.person === owner.person
    );
  };
  return {
    profile,
    getFiles: (scope) => {
      return isOwner(scope) ? _getFiles({ profile, scope }) : [];
    },
    assertOwner: (scope) => {
      if (!isOwner(scope)) {
        throw new LocalStoreError({
          code: owner.person === undefined ? "no_person" : "wrong_person",
          message: "This store is open for somebody else.",
        });
      }
    },
  };
}

function _createUpdate(access: ProfileAccess): LocalStore["update"] {
  return async (scope, key, change) => {
    access.assertOwner(scope);
    const file = _getFile({ profile: access.profile, scope });
    const text = file.get(key);
    const value = change(
      text === undefined ? undefined : (JSON.parse(text) as unknown),
    );
    if (value !== undefined) {
      _refuseBytes(value);
      file.set(key, JSON.stringify(value));
    }
  };
}

function _createReads(
  access: ProfileAccess,
): Pick<LocalStore, "read" | "list"> {
  return {
    read: async (scope, key) => {
      const text = access
        .getFiles(scope)
        .map((file) => {
          return file.get(key);
        })
        .find((value) => {
          return value !== undefined;
        });
      return text === undefined ? undefined : (JSON.parse(text) as unknown);
    },
    list: async (scope, prefix) => {
      return _listFromFiles({ files: access.getFiles(scope), prefix });
    },
  };
}

function _createRemovals(
  access: ProfileAccess,
): Pick<LocalStore, "remove" | "removeAll"> {
  return {
    remove: async (scope, key) => {
      access.assertOwner(scope);
      access.getFiles(scope).forEach((file) => {
        file.delete(key);
      });
    },
    removeAll: async (scope, prefix) => {
      access.assertOwner(scope);
      access.getFiles(scope).forEach((file) => {
        _listFromFiles({ files: [file], prefix }).forEach(({ key }) => {
          file.delete(key);
        });
      });
    },
  };
}

function _openStore(options: {
  profile: InMemoryProfile;
  owner: Readonly<LocalOwner>;
  files: LocalFileStore | undefined;
}): LocalStore {
  const { owner, files } = options;
  const access = _createAccess(options);
  const update = _createUpdate(access);
  return {
    owner,
    ...(files ? { files } : {}),
    ..._createReads(access),
    ..._createRemovals(access),
    write: (scope, key, value) => {
      return update(scope, key, () => {
        return value;
      });
    },
    update,
  };
}

function _createProfiles(
  options: Readonly<{ workspaces: readonly string[] }>,
): InMemoryLocalProfiles {
  const { workspaces } = options;
  const profiles = new Map<string, InMemoryProfile>();
  const allFiles = () => {
    return [...profiles.values()].flatMap((profile) => {
      return [...profile.values()];
    });
  };
  return {
    openStore: (owner, { files } = {}) => {
      const profile = _openProfile({ profiles, owner, workspaces });
      return _openStore({ profile, owner, files });
    },
    removeWorkspace: (owner, workspace) => {
      profiles.get(_profileKey(owner))?.delete(workspace);
    },
    allRecords: () => {
      return _listFromFiles({ files: allFiles(), prefix: "" });
    },
    storedText: () => {
      return allFiles()
        .flatMap((file) => {
          return [...file.values()];
        })
        .join("\n");
    },
  };
}

function _createFileStore(): InMemoryFileStore {
  const blobs = new Map<string, Blob>();
  return {
    files: {
      put: async (_scope, bytes) => {
        const fileId = crypto.randomUUID();
        blobs.set(fileId, bytes);
        return fileId;
      },
      get: async (_scope, fileId) => {
        return blobs.get(fileId);
      },
      remove: async (_scope, fileId) => {
        blobs.delete(fileId);
      },
    },
    ids: () => {
      return [...blobs.keys()];
    },
  };
}

/** A store whose next writes can be made to fail. */
export type FailingLocalStore = {
  store: LocalStore;
  /**
   * Makes the next `write` or `update` fail. The returned mock counts that
   * failure.
   */
  failNextWrite: () => Mock<() => void>;
};

function _createFailingStore(store: LocalStore): FailingLocalStore {
  const failures: Array<Mock<() => void>> = [];
  const failIfAsked = () => {
    const failure = failures.shift();
    if (failure) {
      failure();
      throw new Error("write failed");
    }
  };
  return {
    store: {
      ...store,
      write: async (scope, key, value) => {
        failIfAsked();
        return store.write(scope, key, value);
      },
      update: async (scope, key, change) => {
        failIfAsked();
        return store.update(scope, key, change);
      },
    },
    failNextWrite: () => {
      const failure = vi.fn<() => void>();
      failures.push(failure);
      return failure;
    },
  };
}

/** Creates in-memory storage that follows the rules of the SQLite files. */
export const InMemoryLocalProfiles = {
  /**
   * Creates the storage of one computer. Every person has the given
   * workspaces on it, and a call that names any other workspace fails.
   */
  create: _createProfiles,
  /** Creates a store for the bytes that the records name by ID. */
  createFileStore: _createFileStore,
  /** Wraps any store so that a test can make its next writes fail. */
  createFailingStore: _createFailingStore,
};
