/** Page copies retain their stored pictures without retrying page creation. */
import { afterEach, expect, it, vi } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import * as platform from "$/platform/isDesktop";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { AuthClient } from "@/clients/AuthClient/AuthClient";
import { DataPageDraftClient } from "@/clients/dataPages/drafts/DataPageDraftClient/DataPageDraftClient";
import { DataPagePictureClient } from "@/clients/dataPages/pictures/DataPagePictureClient/DataPagePictureClient";
import { copyDataPage } from "./copyDataPage";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { User } from "$/models/User/User";
import type { Session } from "@supabase/supabase-js";

const SOURCE_ID = "source" as DataPage.Id;
const COPY_ID = "copy" as DataPage.Id;
const ACCOUNT_ID = "author" as User.Id;
const COVER_FILE_ID = "11111111-1111-4111-8111-111111111111.png";
const LOGO_FILE_ID = "22222222-2222-4222-8222-222222222222.webp";
const DOCUMENT: DataPageDocument.T = {
  ...DataPageDocument.makeEmpty(),
  header: {
    title: "Meals (copy)",
    cover: { picture: { fileId: COVER_FILE_ID }, alt: "Dining room" },
    logo: { picture: { fileId: LOGO_FILE_ID }, alt: "Meals logo" },
  },
};
const OPTIONS_WITHOUT_ACCOUNT = {
  sourceDataPageId: SOURCE_ID,
  name: "Meals (copy)",
  document: DOCUMENT,
};
const OPTIONS = { ...OPTIONS_WITHOUT_ACCOUNT, expectedAccountId: ACCOUNT_ID };
const OTHER_SESSION = createPartialDoubleForTest<Session>({
  user: { id: "another-account" },
  access_token: "another-account-token",
});

afterEach(() => {
  vi.restoreAllMocks();
});

it("copies the document's files after the page is stored and returns the number still missing", async () => {
  const created = Promise.withResolvers<DataPage.Id>();
  const createPage = vi
    .spyOn(DataPageDraftClient, "createPageCopy")
    .mockReturnValue(created.promise);
  const copyPictures = vi
    .spyOn(DataPagePictureClient, "copyAll")
    .mockResolvedValue([LOGO_FILE_ID]);

  const options = { ...OPTIONS, pageType: "article" } as const;
  const copy = copyDataPage(options);
  expect(createPage).toHaveBeenCalledExactlyOnceWith(options);
  expect(copyPictures).not.toHaveBeenCalled();
  created.resolve(COPY_ID);

  await expect(copy).resolves.toEqual({
    dataPageId: COPY_ID,
    missingPictureCount: 1,
  });
  expect(copyPictures).toHaveBeenCalledExactlyOnceWith({
    from: SOURCE_ID,
    to: COPY_ID,
    fileIds: [COVER_FILE_ID, LOGO_FILE_ID],
    expectedAccountId: ACCOUNT_ID,
  });
  expect(createPage).toHaveBeenCalledTimes(1);
});

it.each([
  {
    sessionStatus: "another account is signed in",
    getCurrentSession: async () => {
      return OTHER_SESSION;
    },
  },
  {
    sessionStatus: "session lookup fails",
    getCurrentSession: async () => {
      throw new Error("Session unavailable");
    },
  },
])(
  "requires the opening account before copying a page with pictures when $sessionStatus",
  async ({ getCurrentSession }) => {
    const getSession = vi
      .spyOn(AuthClient, "getCurrentSession")
      .mockImplementation(getCurrentSession);
    const createPage = vi
      .spyOn(DataPageDraftClient, "createPageCopy")
      .mockResolvedValue(COPY_ID);
    const copyPictures = vi
      .spyOn(DataPagePictureClient, "copyAll")
      .mockResolvedValue([]);

    await expect(copyDataPage(OPTIONS_WITHOUT_ACCOUNT)).rejects.toThrow(
      "The account that opened the page is required",
    );

    expect(getSession).not.toHaveBeenCalled();
    expect(createPage).not.toHaveBeenCalled();
    expect(copyPictures).not.toHaveBeenCalled();
  },
);

it("skips remote picture storage and session lookup on desktop", async () => {
  vi.spyOn(platform, "isDesktop").mockReturnValue(true);
  vi.spyOn(DataPageDraftClient, "createPageCopy").mockResolvedValue(COPY_ID);
  const getSession = vi.spyOn(AuthClient, "getCurrentSession");
  const copyPictures = vi
    .spyOn(DataPagePictureClient, "copyAll")
    .mockResolvedValue([]);

  await expect(copyDataPage(OPTIONS_WITHOUT_ACCOUNT)).resolves.toEqual({
    dataPageId: COPY_ID,
    missingPictureCount: 0,
  });
  expect(getSession).not.toHaveBeenCalled();
  expect(copyPictures).not.toHaveBeenCalled();
});

it("skips copying files when the page could not be created", async () => {
  const error = new Error("Could not create a page");
  vi.spyOn(DataPageDraftClient, "createPageCopy").mockRejectedValue(error);
  const copyPictures = vi
    .spyOn(DataPagePictureClient, "copyAll")
    .mockResolvedValue([]);

  await expect(copyDataPage(OPTIONS)).rejects.toBe(error);
  expect(copyPictures).not.toHaveBeenCalled();
});

it.each([DataPageDocument.makeEmpty(), undefined])(
  "skips picture storage when there are no stored picture references",
  async (document) => {
    const getSession = vi.spyOn(AuthClient, "getCurrentSession");
    vi.spyOn(DataPageDraftClient, "createPageCopy").mockResolvedValue(COPY_ID);
    const copyPictures = vi
      .spyOn(DataPagePictureClient, "copyAll")
      .mockResolvedValue([]);

    await expect(
      copyDataPage({ ...OPTIONS_WITHOUT_ACCOUNT, document }),
    ).resolves.toEqual({
      dataPageId: COPY_ID,
      missingPictureCount: 0,
    });
    expect(getSession).not.toHaveBeenCalled();
    expect(copyPictures).not.toHaveBeenCalled();
  },
);
