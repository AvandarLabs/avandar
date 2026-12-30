import type { DataPage } from "$/models/DataPage/DataPage";
import type { User } from "$/models/User/User";

type PageAccount = { accountId: User.Id; dataPageId: DataPage.Id };
const deniedInMemory = new Set<string>();

function _key(options: Readonly<PageAccount>): string {
  return `avandar:data-page-access-denied:${options.accountId}:${options.dataPageId}`;
}

/**
 * Keeps a known editor-access denial ahead of older offline draft copies.
 * Used by the editor route. Records are account-bound and contain no content.
 */
export const DataPageAccessDenials = {
  /** Remembers a live denial even when persistent storage is unavailable. */
  record: (options: Readonly<PageAccount>): void => {
    const key = _key(options);
    deniedInMemory.add(key);
    try {
      localStorage.setItem(key, "1");
      deniedInMemory.delete(key);
    } catch {
      // The current session must still honor a denial if storage is full.
    }
  },
  /** Allows offline fallback again after a fresh live permission succeeds. */
  clear: (options: Readonly<PageAccount>): void => {
    const key = _key(options);
    try {
      localStorage.removeItem(key);
      deniedInMemory.delete(key);
    } catch {
      // Live access can proceed, but offline access stays conservative.
    }
  },
  /** Returns true when this account was denied or storage cannot be checked. */
  has: (options: Readonly<PageAccount>): boolean => {
    const key = _key(options);
    if (deniedInMemory.has(key)) {
      return true;
    }
    try {
      return localStorage.getItem(key) !== null;
    } catch {
      return true;
    }
  },
};
