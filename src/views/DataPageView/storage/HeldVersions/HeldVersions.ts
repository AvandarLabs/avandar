import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { DataPageType } from "$/models/DataPage/DataPageType/DataPageType";

/** A version of the page that only this tab has. */
export type HeldVersion = {
  id: string;
  document: DataPageDocument.T;
  pageType: DataPageType;
  /** The editor still shows it. False after showing the newer version. */
  isOnScreen: boolean;
  /** When editing stopped, used to distinguish several held versions. */
  heldAt?: number;
};

type Action =
  | {
      type: "hold";
      id: string;
      document: DataPageDocument.T;
      pageType: DataPageType;
      heldAt?: number;
    }
  | { type: "leaveScreen" }
  | { type: "letGo"; id: string };

/** Keeps every stopped version until its author explicitly lets it go. */
export function reduceHeldVersions(
  versions: readonly HeldVersion[],
  action: Action,
): HeldVersion[] {
  switch (action.type) {
    case "hold":
      return [
        ...versions,
        {
          id: action.id,
          document: action.document,
          pageType: action.pageType,
          isOnScreen: true,
          heldAt: action.heldAt,
        },
      ];
    case "leaveScreen":
      return versions.map((version) => {
        return { ...version, isOnScreen: false };
      });
    case "letGo":
      return versions.filter((version) => {
        return version.id !== action.id;
      });
  }
}
