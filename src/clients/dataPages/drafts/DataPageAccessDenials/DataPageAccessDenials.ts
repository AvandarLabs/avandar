import type { DataPage } from "$/models/DataPage/DataPage";
import type { User } from "$/models/User/User";

type PageAccount = { accountId: User.Id; dataPageId: DataPage.Id };
type ObservedDenial = {
  stored: string | undefined;
  memory: string | undefined;
};
const deniedInMemory = new Map<string, string>();

function _key(options: Readonly<PageAccount>): string {
  return `avandar:data-page-access-denied:${options.accountId}:${options.dataPageId}`;
}

/**
 * Keeps a known editor-access denial ahead of older offline draft copies.
 * Used by the editor route. Records are account-bound and contain no content.
 */
export const DataPageAccessDenials = {
  /** Remembers a distinct live denial even when storage is unavailable. */
  record: (options: Readonly<PageAccount>): void => {
    const key = _key(options);
    const token = crypto.randomUUID();
    deniedInMemory.set(key, token);
    try {
      localStorage.setItem(key, token);
      if (deniedInMemory.get(key) === token) {
        deniedInMemory.delete(key);
      }
    } catch {
      // The current session must still honor a denial if storage is full.
    }
  },
  /** Captures only the denials a new permission request can acknowledge. */
  capture: (options: Readonly<PageAccount>): ObservedDenial => {
    const key = _key(options);
    const memory = deniedInMemory.get(key);
    try {
      return { memory, stored: localStorage.getItem(key) ?? undefined };
    } catch {
      return { memory, stored: undefined };
    }
  },
  /**
   * Acknowledges the captured denial after live allowance. False means a newer
   * denial blocks this request. Failed storage keeps offline access denied.
   */
  acknowledge: (
    options: Readonly<PageAccount & { observed: ObservedDenial }>,
  ): boolean => {
    const key = _key(options);
    const memory = deniedInMemory.get(key);
    if (memory !== undefined && memory !== options.observed.memory) {
      return false;
    }
    try {
      if (options.observed.stored !== undefined) {
        // Never remove the denial key: another tab can replace it between
        // any read and write. An old acknowledgment cannot match a new token.
        localStorage.setItem(`${key}:allowed`, options.observed.stored);
      }
    } catch {
      // Live access can proceed, but offline access stays conservative.
    }
    if (deniedInMemory.get(key) === options.observed.memory) {
      deniedInMemory.delete(key);
    }
    if (deniedInMemory.has(key)) {
      return false;
    }
    try {
      const current = localStorage.getItem(key);
      return current === null || current === options.observed.stored;
    } catch {
      return true;
    }
  },
  /** Returns true for an unacknowledged denial or unreadable storage. */
  has: (options: Readonly<PageAccount>): boolean => {
    const key = _key(options);
    if (deniedInMemory.has(key)) {
      return true;
    }
    try {
      const token = localStorage.getItem(key);
      if (token === null) {
        return false;
      }
      return (
        localStorage.getItem(`${key}:allowed`) !== token ||
        localStorage.getItem(key) !== token
      );
    } catch {
      return true;
    }
  },
};
