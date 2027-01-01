/** A list copy uses the stored page and the account that asked for it. */
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { DataPageDraftClient } from "@/clients/dataPages/drafts/DataPageDraftClient/DataPageDraftClient";
import { DataPagePictureClient } from "@/clients/dataPages/pictures/DataPagePictureClient/DataPagePictureClient";
import { i18n } from "@/i18n/i18n";
import { copyStoredDataPage } from "./copyStoredDataPage";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { User } from "$/models/User/User";
import type { DataPageDraft } from "@/clients/dataPages/drafts/DataPageDraftClient/DataPageDraftClient";

const SOURCE = "source" as DataPage.Id;
const COPY = "copy" as DataPage.Id;
const ACCOUNT = "author" as User.Id;
const COVER_FILE = "11111111-1111-4111-8111-111111111111.png";
const BLOCK_FILE = "22222222-2222-4222-8222-222222222222.webp";
const PAGE = createPartialDoubleForTest<DataPage.T>({
  id: SOURCE,
  name: "List name",
  pageType: "article",
});
const OPTIONS = {
  dataPage: PAGE,
  expectedAccountId: ACCOUNT,
  translate: i18n._.bind(i18n),
};
const DRAFT: DataPageDraft = {
  dataPageId: SOURCE,
  updatedBy: ACCOUNT,
  updatedAt: "2026-05-01T12:00:00Z",
  revision: 2,
  document: DataPageDocument.toJson({
    ...DataPageDocument.makeEmpty(),
    header: {
      title: "Meals",
      cover: { picture: { fileId: COVER_FILE }, alt: "Dining room" },
    },
    blocks: [
      {
        id: "meal-picture",
        type: "image",
        picture: { fileId: BLOCK_FILE },
        alt: "Meals",
      },
    ],
  }),
};

beforeEach(() => {
  vi.spyOn(DataPageDraftClient, "getDraft").mockResolvedValue(DRAFT);
  vi.spyOn(DataPageDraftClient, "createPageCopy").mockResolvedValue(COPY);
  vi.spyOn(DataPagePictureClient, "copyAll").mockResolvedValue([]);
});

afterEach(() => {
  vi.restoreAllMocks();
});

it("uses the stored draft title and copies the cover and picture block under the requesting account", async () => {
  await expect(copyStoredDataPage(OPTIONS)).resolves.toEqual({
    status: "copied",
    dataPageId: COPY,
    name: "Meals (copy)",
    missingPictureCount: 0,
  });

  expect(DataPageDraftClient.getDraft).toHaveBeenCalledExactlyOnceWith({
    dataPageId: SOURCE,
    expectedAccountId: ACCOUNT,
    includePageType: true,
    verifyCurrent: true,
  });
  expect(DataPageDraftClient.createPageCopy).toHaveBeenCalledExactlyOnceWith({
    sourceDataPageId: SOURCE,
    expectedAccountId: ACCOUNT,
    name: "Meals (copy)",
    document: expect.objectContaining({
      header: expect.objectContaining({ title: "Meals (copy)" }),
    }),
  });
  expect(DataPagePictureClient.copyAll).toHaveBeenCalledExactlyOnceWith({
    from: SOURCE,
    to: COPY,
    fileIds: [COVER_FILE, BLOCK_FILE],
    expectedAccountId: ACCOUNT,
  });
});

it("gives a blank draft the same untitled copy name in the list and on the page", async () => {
  vi.mocked(DataPageDraftClient.getDraft).mockResolvedValue({
    ...DRAFT,
    document: DataPageDocument.toJson({
      ...DataPageDocument.makeEmpty(),
      header: { title: "   " },
    }),
  });

  await expect(copyStoredDataPage(OPTIONS)).resolves.toMatchObject({
    name: "Untitled page (copy)",
    selectTitle: true,
  });
  expect(DataPageDraftClient.createPageCopy).toHaveBeenCalledWith(
    expect.objectContaining({
      document: expect.objectContaining({
        header: { title: "Untitled page (copy)" },
      }),
    }),
  );
});

it("copies a legacy page by its row name without writing a draft or changing its type", async () => {
  vi.mocked(DataPageDraftClient.getDraft).mockResolvedValue(undefined);

  await expect(copyStoredDataPage(OPTIONS)).resolves.toMatchObject({
    status: "copied",
    name: "List name (copy)",
  });
  expect(DataPageDraftClient.createPageCopy).toHaveBeenCalledExactlyOnceWith({
    sourceDataPageId: SOURCE,
    expectedAccountId: ACCOUNT,
    name: "List name (copy)",
    document: undefined,
  });
});

it.each([
  { name: "newer", document: { version: 2 } },
  { name: "damaged", document: { version: 1 } },
])("refuses to copy a $name draft", async ({ document }) => {
  vi.mocked(DataPageDraftClient.getDraft).mockResolvedValue({
    ...DRAFT,
    document,
  });

  await expect(copyStoredDataPage(OPTIONS)).resolves.toEqual({
    status: "unreadable",
  });
  expect(DataPageDraftClient.createPageCopy).not.toHaveBeenCalled();
});

it("reads once more under the same account when a draft appeared during a legacy copy", async () => {
  vi.mocked(DataPageDraftClient.getDraft).mockResolvedValueOnce(undefined);
  vi.mocked(DataPageDraftClient.createPageCopy).mockRejectedValueOnce({
    code: "23514",
    hint: "data_page_has_draft",
  });

  await expect(copyStoredDataPage(OPTIONS)).resolves.toMatchObject({
    status: "copied",
    name: "Meals (copy)",
  });
  expect(DataPageDraftClient.getDraft).toHaveBeenCalledTimes(2);
  expect(DataPageDraftClient.getDraft).toHaveBeenLastCalledWith({
    dataPageId: SOURCE,
    expectedAccountId: ACCOUNT,
    includePageType: true,
    verifyCurrent: true,
  });
  expect(DataPageDraftClient.createPageCopy).toHaveBeenCalledTimes(2);
  expect(DataPageDraftClient.createPageCopy).toHaveBeenLastCalledWith(
    expect.objectContaining({
      name: "Meals (copy)",
      expectedAccountId: ACCOUNT,
    }),
  );
});

it("stops after the second legacy copy refusal", async () => {
  const refusal = { code: "23514", hint: "data_page_has_draft" };
  vi.mocked(DataPageDraftClient.getDraft).mockResolvedValue(undefined);
  vi.mocked(DataPageDraftClient.createPageCopy).mockRejectedValue(refusal);

  await expect(copyStoredDataPage(OPTIONS)).rejects.toBe(refusal);
  expect(DataPageDraftClient.getDraft).toHaveBeenCalledTimes(2);
  expect(DataPageDraftClient.createPageCopy).toHaveBeenCalledTimes(2);
});

it("does not create a copy when the stored draft cannot be verified", async () => {
  const error = new Error("Network unavailable");
  vi.mocked(DataPageDraftClient.getDraft).mockImplementation((options) => {
    return options.verifyCurrent
      ? Promise.reject(error)
      : Promise.resolve(DRAFT);
  });

  await expect(copyStoredDataPage(OPTIONS)).rejects.toBe(error);
  expect(DataPageDraftClient.createPageCopy).not.toHaveBeenCalled();
  expect(DataPagePictureClient.copyAll).not.toHaveBeenCalled();
});
