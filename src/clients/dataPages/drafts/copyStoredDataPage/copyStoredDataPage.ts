import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { isGadgetReadable } from "@/views/DataPageView/gadgets/isGadgetReadable";
import { copyDataPage } from "../copyDataPage/copyDataPage";
import { DataPageDraftClient } from "../DataPageDraftClient/DataPageDraftClient";
import { makeCopyNameAndTitleFromTitle } from "../makeCopyNameAndTitleFromTitle/makeCopyNameAndTitleFromTitle";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { User } from "$/models/User/User";
import type { MessageDescriptor } from "@lingui/core";

type Options = {
  dataPage: DataPage.T;
  translate: (message: MessageDescriptor) => string;
  /** The account that chose to make a copy. */
  expectedAccountId: User.Id;
};

/** A stored copy or a draft this version cannot read well enough to copy. */
export type CopyStoredDataPageResult =
  | {
      status: "copied";
      dataPageId: DataPage.Id;
      name: string;
      missingPictureCount: number;
    }
  | { status: "unreadable" };

async function _copyStoredDataPage(
  options: Readonly<Options>,
  canRetry: boolean,
): Promise<CopyStoredDataPageResult> {
  const { dataPage, translate, expectedAccountId } = options;
  const draft = await DataPageDraftClient.getDraft({
    dataPageId: dataPage.id,
    expectedAccountId,
    includePageType: true,
    verifyCurrent: true,
  });
  if (draft === undefined) {
    const { name } = makeCopyNameAndTitleFromTitle({
      translate,
      title: dataPage.name,
    });
    try {
      const copy = await copyDataPage({
        sourceDataPageId: dataPage.id,
        name,
        document: undefined,
        expectedAccountId,
      });
      return { status: "copied", name, ...copy };
    } catch (error) {
      // A draft can appear between reading the page and asking for its copy.
      if (
        canRetry &&
        typeof error === "object" &&
        error !== null &&
        "hint" in error &&
        error.hint === "data_page_has_draft"
      ) {
        return _copyStoredDataPage(options, false);
      }
      throw error;
    }
  }

  const result = DataPageDocument.fromJson(draft.document, { isGadgetReadable });
  if (result.status !== "ready") {
    return { status: "unreadable" };
  }
  const { document } = result;
  const { name, title } = makeCopyNameAndTitleFromTitle({
    translate,
    title: document.header.title,
  });
  const copy = await copyDataPage({
    sourceDataPageId: dataPage.id,
    name,
    document: {
      ...document,
      header: { ...document.header, title: title || name },
    },
    expectedAccountId,
  });
  return { status: "copied", name, ...copy };
}

/** Makes a copy from the saved page, in either format, for a web list action. */
export function copyStoredDataPage(
  options: Readonly<Options>,
): Promise<CopyStoredDataPageResult> {
  return _copyStoredDataPage(options, true);
}
