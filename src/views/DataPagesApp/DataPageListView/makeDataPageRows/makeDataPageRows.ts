import type { DataPage } from "$/models/DataPage/DataPage";
import type { User } from "$/models/User/User";
import type { DataPageDraftSummary } from "@/clients/dataPages/drafts/DataPageDraftClient/DataPageDraftClient";

/** Page and readable draft metadata used by the list and its controls. */
export type DataPageRow = {
  dataPage: DataPage.T;
  /** Empty when the page has no title. */
  title: string;
  /** The later of the draft's and the page's own last change. */
  lastEditedAt: string;
  isMine: boolean;
  /** The person's own page, or one whose draft they can read. */
  isKnownToBeEditable: boolean;
};

/** Combines pages and readable drafts into rows for the page list. */
export function makeDataPageRows(options: {
  dataPages: readonly DataPage.T[];
  drafts: readonly DataPageDraftSummary[];
  currentUserId: User.Id | undefined;
}): DataPageRow[] {
  const { dataPages, drafts, currentUserId } = options;
  const draftsByPage = new Map(
    drafts.map((draft) => {
      return [draft.dataPageId, draft];
    }),
  );
  return dataPages.map((dataPage) => {
    const draft = draftsByPage.get(dataPage.id);
    const isMine =
      currentUserId === undefined || dataPage.ownerId === currentUserId;
    const title = draft?.title ?? dataPage.name;
    return {
      dataPage,
      title: title.trim() === "" ? "" : title,
      lastEditedAt:
        draft && Date.parse(draft.updatedAt) > Date.parse(dataPage.updatedAt)
          ? draft.updatedAt
          : dataPage.updatedAt,
      isMine,
      isKnownToBeEditable:
        (currentUserId !== undefined && dataPage.ownerId === currentUserId) ||
        draft !== undefined,
    };
  });
}
