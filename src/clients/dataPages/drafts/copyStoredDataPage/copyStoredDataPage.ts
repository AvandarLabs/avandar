import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { isGadgetReadable } from "@/views/DataPageView/gadgets/isGadgetReadable";
import { copyDataPage } from "../copyDataPage/copyDataPage";
import { DataPageDraftClient } from "../DataPageDraftClient/DataPageDraftClient";
import { DraftAppearedError } from "../DataPageDraftClient/DraftAppearedError";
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
      selectTitle?: true;
    }
  | { status: "unreadable" };

async function _copyLegacyPage(
  options: Readonly<Options>,
): Promise<CopyStoredDataPageResult> {
  const { dataPage, translate, expectedAccountId } = options;
  const { name } = makeCopyNameAndTitleFromTitle({
    translate,
    title: dataPage.name,
  });
  const copy = await copyDataPage({
    sourceDataPageId: dataPage.id,
    name,
    document: undefined,
    expectedAccountId,
  });
  return {
    status: "copied",
    name,
    ...copy,
    ...(dataPage.name.trim() === "" ? { selectTitle: true as const } : {}),
  };
}

async function _copyStoredDataPageOnce(
  options: Readonly<Options>,
): Promise<CopyStoredDataPageResult> {
  const { dataPage, translate, expectedAccountId } = options;
  const draft = await DataPageDraftClient.getDraft({
    dataPageId: dataPage.id,
    expectedAccountId,
    includePageType: true,
    verifyCurrent: true,
  });
  if (draft === undefined) {
    return await _copyLegacyPage(options);
  }

  const result = DataPageDocument.fromJson(draft.document, {
    isGadgetReadable,
  });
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
      header: { ...document.header, title },
    },
    expectedAccountId,
  });
  return {
    status: "copied",
    name,
    ...copy,
    ...(document.header.title.trim() === ""
      ? { selectTitle: true as const }
      : {}),
  };
}

/**
 * Makes a copy from the saved page, in either format, for a web list action.
 */
export async function copyStoredDataPage(
  options: Readonly<Options>,
): Promise<CopyStoredDataPageResult> {
  try {
    return await _copyStoredDataPageOnce(options);
  } catch (error) {
    // The live read and the copy RPC share one retry for an appearing draft.
    if (
      error instanceof DraftAppearedError ||
      (typeof error === "object" &&
        error !== null &&
        "hint" in error &&
        error.hint === "data_page_has_draft")
    ) {
      return _copyStoredDataPageOnce(options);
    }
    throw error;
  }
}
