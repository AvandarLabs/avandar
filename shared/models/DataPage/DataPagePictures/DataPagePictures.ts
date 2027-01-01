import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument.ts";
import type { DataPage } from "$/models/DataPage/DataPage.ts";

/** MIME types that data page picture storage accepts. */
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
  /** Private storage bucket for draft pictures. */
  BUCKET: "data-page-pictures",

  /** Maximum width or height of a stored picture, in pixels. */
  MAX_SIDE: 2000,

  /** Maximum size of an encoded picture, in bytes. */
  MAX_STORED_BYTES: 10485760,

  /** Checks for the UUID and extension used in stored picture names. */
  isFileId: (value: string): boolean => {
    return FILE_ID_PATTERN.test(value);
  },

  /** Generates a new storage name with the extension for this MIME type. */
  makeFileId: (type: PictureFileType): string => {
    return `${crypto.randomUUID()}.${EXTENSION_BY_TYPE[type]}`;
  },

  /** Returns the MIME type promised by a valid picture name. */
  getContentType: (fileId: string): PictureFileType => {
    if (!FILE_ID_PATTERN.test(fileId)) {
      throw new Error("Invalid picture file ID");
    }
    if (fileId.endsWith(".jpg")) {
      return "image/jpeg";
    }
    return fileId.endsWith(".png") ? "image/png" : "image/webp";
  },

  /** Returns the object path for a named picture in a draft's folder. */
  getDraftPath: (options: {
    dataPageId: DataPage.Id;
    fileId: string;
  }): string => {
    if (!FILE_ID_PATTERN.test(options.fileId)) {
      throw new Error("Invalid picture file ID");
    }
    return `${options.dataPageId}/${options.fileId}`;
  },

  /** Lists the distinct valid stored picture names used in a document. */
  getFileIdsFromDocument: (document: DataPageDocument.T): string[] => {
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
