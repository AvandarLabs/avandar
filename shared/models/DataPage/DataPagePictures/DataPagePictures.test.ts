import { describe, expect, it } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument.ts";
import {
  DataPagePictures,
  type PictureFileType,
} from "$/models/DataPage/DataPagePictures/DataPagePictures.ts";
import type { DataPage } from "$/models/DataPage/DataPage.ts";

const UUID = "abcdef12-3456-4789-8abc-def012345678";
const COVER = `${UUID}.png`;
const LOGO = "11111111-1111-4111-8111-111111111111.jpg";
const IN_COLUMN = "22222222-2222-4222-8222-222222222222.webp";
const TWICE = "33333333-3333-4333-8333-333333333333.png";
const DATA_PAGE_ID = "44444444-4444-4444-8444-444444444444" as DataPage.Id;

describe("DataPagePictures", () => {
  it.each(["png", "jpg", "webp"])(
    "makes a valid %s name with its content type",
    (extension) => {
      const type =
        `image/${extension === "jpg" ? "jpeg" : extension}` as PictureFileType;
      const fileId = DataPagePictures.makeFileId(type);
      expect(fileId.endsWith(`.${extension}`)).toBe(true);
      expect(DataPagePictures.isFileId(fileId)).toBe(true);
      expect(DataPagePictures.getContentType(fileId)).toBe(type);
    },
  );

  it.each([
    "a.jpg",
    "../x.jpg",
    `${UUID}.gif`,
    `${UUID.toUpperCase()}.jpg`,
    `p/${UUID}.jpg`,
  ])("rejects the file ID %s", (value) => {
    expect(DataPagePictures.isFileId(value)).toBe(false);
  });

  it("addresses a valid draft picture inside its page folder", () => {
    expect(
      DataPagePictures.getDraftPath({
        dataPageId: DATA_PAGE_ID,
        fileId: COVER,
      }),
    ).toBe(`${DATA_PAGE_ID}/${COVER}`);
  });

  it("rejects a draft path that escapes its page folder", () => {
    expect(() => {
      return DataPagePictures.getDraftPath({
        dataPageId: DATA_PAGE_ID,
        fileId: "../x.jpg",
      });
    }).toThrow();
  });

  it("lists valid stored pictures once, including those inside columns", () => {
    const document: DataPageDocument.T = {
      ...DataPageDocument.makeEmpty(),
      header: {
        title: "",
        cover: { picture: { fileId: COVER }, alt: "" },
        logo: { picture: { fileId: LOGO }, alt: "" },
      },
      blocks: [
        {
          type: "row",
          id: "row",
          columns: [
            {
              id: "column",
              width: 1200,
              blocks: [
                {
                  type: "image",
                  id: "inside",
                  picture: { fileId: IN_COLUMN },
                  alt: "",
                },
              ],
            },
          ],
        },
        { type: "image", id: "one", picture: { fileId: TWICE }, alt: "" },
        { type: "image", id: "two", picture: { fileId: TWICE }, alt: "" },
        { type: "image", id: "empty", picture: null, alt: "" },
        {
          type: "image",
          id: "url",
          picture: { url: "https://example.org/a.png" },
          alt: "",
        },
        {
          type: "image",
          id: "invalid",
          picture: { fileId: "../x.jpg" },
          alt: "",
        },
      ],
    };
    expect(DataPagePictures.getFileIdsFromDocument(document)).toEqual([
      COVER,
      LOGO,
      IN_COLUMN,
      TWICE,
    ]);
  });
});
