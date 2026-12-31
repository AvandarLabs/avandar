/**
 * A computer whose chats and drafts are in files with the SQLite rules, for
 * tests of the code above `LocalRecordCaches`. A test replaces the module
 * `createBrowserStorageLocalStore` and opens this device's stores instead.
 */
import { InMemoryLocalProfiles } from "@sync/src/__tests__/InMemoryLocalProfiles";
import type { LocalStore } from "@avandar/sync";

/** One computer. Its files outlive the app that a test loads. */
export type LocalDevice = {
  /** Opens a person's store, as the app does. */
  openStore: (options: Readonly<{ person: string }>) => LocalStore;
  /** Makes calls of one kind wait. Returns the function that lets them go. */
  hold: (calls: "lists" | "writes") => () => void;
  /** Makes calls fail for keys that start with `prefix`, until undone. */
  fail: (options: { calls: "lists" | "writes"; prefix: string }) => () => void;
  /** Deletes a person's files of one workspace. */
  removeWorkspace: (options: { person: string; workspace: string }) => void;
  /** Returns the text of every file, to prove what was never stored. */
  storedText: () => string;
};

type Calls = "lists" | "writes";

type Faults = Pick<LocalDevice, "hold" | "fail"> & {
  /** Returns the store with its calls held or failed as asked. */
  wrap: (store: LocalStore) => LocalStore;
};

function _wrapStore(
  options: Readonly<{
    store: LocalStore;
    pass: (calls: Calls, key: string) => Promise<void>;
  }>,
): LocalStore {
  const { store, pass } = options;
  return {
    ...store,
    write: async (scope, key, value) => {
      await pass("writes", key);
      return store.write(scope, key, value);
    },
    update: async (scope, key, change) => {
      await pass("writes", key);
      return store.update(scope, key, change);
    },
    remove: async (scope, key) => {
      await pass("writes", key);
      return store.remove(scope, key);
    },
    list: async (scope, prefix) => {
      await pass("lists", prefix);
      return store.list(scope, prefix);
    },
  };
}

function _createFaults(): Faults {
  const gates = { lists: Promise.resolve(), writes: Promise.resolve() };
  const failures = { lists: new Set<string>(), writes: new Set<string>() };
  const pass = async (calls: Calls, key: string) => {
    await gates[calls];
    const isFailing = [...failures[calls]].some((prefix) => {
      return key.startsWith(prefix);
    });
    if (isFailing) {
      throw new Error("The disk is full.");
    }
  };
  return {
    wrap: (store) => {
      return _wrapStore({ store, pass });
    },
    hold: (calls) => {
      let release = () => {};
      gates[calls] = new Promise((resolve) => {
        release = resolve;
      });
      return release;
    },
    fail: ({ calls, prefix }) => {
      failures[calls].add(prefix);
      return () => {
        failures[calls].delete(prefix);
      };
    },
  };
}

function _createDevice(
  options: Readonly<{ project: string; workspaces: readonly string[] }>,
): LocalDevice {
  const { project, workspaces } = options;
  const profiles = InMemoryLocalProfiles.create({ workspaces });
  const faults = _createFaults();
  return {
    openStore: ({ person }) => {
      const store = profiles.openStore({ project, person });
      return faults.wrap(store);
    },
    hold: faults.hold,
    fail: faults.fail,
    removeWorkspace: ({ person, workspace }) => {
      profiles.removeWorkspace({ project, person }, workspace);
    },
    storedText: profiles.storedText,
  };
}

/** Creates the computer that a test runs the app on. */
export const LocalDeviceFixture = {
  /** Creates an empty computer with the given workspaces on it. */
  create: _createDevice,
};
