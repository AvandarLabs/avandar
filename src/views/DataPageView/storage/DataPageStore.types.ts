import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { DataPageType } from "$/models/DataPage/DataPageType/DataPageType";
import type { User } from "$/models/User/User";

/** What storing a page came to. */
export type SaveDataPageResult =
  | { status: "saved"; revision: number }
  /** Someone else stored a newer version. Nothing was written. */
  | { status: "stale"; updatedBy?: User.Id }
  | { status: "refused" }
  | { status: "failed" };

/** Where one page is kept. The editor knows nothing else about storage. */
export type DataPageStore = {
  load: () => Promise<
    DataPageDocument.ReadResult & { revision: number; pageType: DataPageType }
  >;

  /** Stores the page if `revision` is still the latest one. */
  save: (
    document: DataPageDocument.T,
    revision: number,
    pageType: DataPageType,
  ) => Promise<SaveDataPageResult>;

  /** Refreshes the last confirmed offline copy when this editor closes. */
  refreshOfflineCopy?: () => Promise<void>;

  /** Starts the offline refresh during pagehide, before the document closes. */
  refreshOfflineCopyWhileClosing?: () => void;

  /**
   * Hands a change over while the tab closes. False or absent: it could not be.
   */
  saveWhileClosing?: (
    document: DataPageDocument.T,
    revision: number,
    pageType: DataPageType,
  ) => boolean;

  /** A queued closing save still needs confirmation before silently leaving. */
  requiresClosingSaveConfirmation?: boolean;
};
