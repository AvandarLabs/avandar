import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument.ts";
import type { DataPage } from "$/models/DataPage/DataPage.ts";

export type PictureFileType = "image/png" | "image/jpeg" | "image/webp";

const FILE_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpg|webp)$/;
const EXTENSION_BY_TYPE = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
} as const;

/**
 * Names and locates stored pictures used by data page drafts and publications.
 */
export const DataPagePictures = {
  BUCKET: "data-page-pictures",
  MAX_SIDE: 2000,
  MAX_STORED_BYTES: 10485760,

  isFileId: (value: string): boolean => {
    return FILE_ID_PATTERN.test(value);
  },

  makeFileId: (type: PictureFileType): string => {
    return `${crypto.randomUUID()}.${EXTENSION_BY_TYPE[type]}`;
  },

  getContentType: (fileId: string): PictureFileType => {
    if (!FILE_ID_PATTERN.test(fileId)) {
      throw new Error("Invalid picture file ID");
    }
    if (fileId.endsWith(".jpg")) {
      return "image/jpeg";
    }
    return fileId.endsWith(".png") ? "image/png" : "image/webp";
  },

  getDraftPath: (options: {
    dataPageId: DataPage.Id;
    fileId: string;
  }): string => {
    if (!FILE_ID_PATTERN.test(options.fileId)) {
      throw new Error("Invalid picture file ID");
    }
    return `${options.dataPageId}/${options.fileId}`;
  },

  getFileIds: (document: DataPageDocument.T): string[] => {
    return [
      ...new Set(
        DataPageDocument.getPictures(document).flatMap(({ picture }) => {
          return "fileId" in picture && FILE_ID_PATTERN.test(picture.fileId)
            ? [picture.fileId]
            : [];
        }),
      ),
    ];
  },
} as const;
