import { createDexieLocalStore } from "@/clients/localRecords/createDexieLocalStore";
import { SignedInPerson } from "@/clients/localRecords/SignedInPerson";
import { AvaDexie } from "@/db/dexie/AvaDexie";
import type { LocalStore } from "@avandar/sync";

/**
 * Names the only project whose records a browser database holds. The database
 * belongs to one web address, which serves one project.
 */
const BROWSER_PROJECT = "browser";

/**
 * Returns the store of records that stay on this computer, always open for
 * the person the app shows as signed in. Give it to `createLocalCrudClient`,
 * for example to create the client of a privacy log.
 *
 * Each call opens the store for the person signed in at that moment. A change
 * that began under somebody else names that person in its scope, so the store
 * refuses it instead of saving it under the wrong person.
 */
export function getLocalStore(): LocalStore {
  const openStore = () => {
    return createDexieLocalStore({
      db: AvaDexie.DB,
      owner: { project: BROWSER_PROJECT, person: SignedInPerson.getId() },
    });
  };
  return {
    get owner() {
      return openStore().owner;
    },
    read: (scope, key) => {
      return openStore().read(scope, key);
    },
    write: (scope, key, value) => {
      return openStore().write(scope, key, value);
    },
    update: (scope, key, change) => {
      return openStore().update(scope, key, change);
    },
    list: (scope, prefix) => {
      return openStore().list(scope, prefix);
    },
    remove: (scope, key) => {
      return openStore().remove(scope, key);
    },
    removeAll: (scope, prefix) => {
      return openStore().removeAll(scope, prefix);
    },
  };
}
