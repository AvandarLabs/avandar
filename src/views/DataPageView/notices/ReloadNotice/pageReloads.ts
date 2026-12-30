import type { DataPage } from "$/models/DataPage/DataPage";

/**
 * Remembers ReloadNotice's attempt until DataPageView or the legacy edit route
 * opens that page successfully, so an unsupported page cannot loop on reload.
 */
export const pageReloads = {
  /** Whether this tab has already tried reloading this page. */
  hasReloaded: (dataPageId: DataPage.Id): boolean => {
    try {
      return (
        sessionStorage.getItem(`avandar:page-reload:${dataPageId}`) === "1"
      );
    } catch {
      return false;
    }
  },
  /** Marks the page before asking the browser to reload. */
  remember: (dataPageId: DataPage.Id): void => {
    try {
      sessionStorage.setItem(`avandar:page-reload:${dataPageId}`, "1");
    } catch {
      // The notice still works when session storage is unavailable.
    }
  },
  /** Removes a failed offline attempt or a successfully opened page's mark. */
  clear: (dataPageId: DataPage.Id): void => {
    try {
      sessionStorage.removeItem(`avandar:page-reload:${dataPageId}`);
    } catch {
      // Session storage is optional in restricted browsers.
    }
  },
};
