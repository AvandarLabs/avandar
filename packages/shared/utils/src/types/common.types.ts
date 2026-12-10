import type { EmptyObject } from "type-fest";

/** Public type for UUID. */
export type UUID<B extends string = never> = [B] extends [never]
  ? Brand<string, "UUID">
  : Brand<string, `${B}UUID`>;

/** Public type for readonly record. */
export type ReadonlyRecord<K extends PropertyKey, V> = Readonly<Record<K, V>>;

/** Public type for unknown object. */
export type UnknownObject = Record<PropertyKey, unknown>;

/** Public type for unknown array. */
export type UnknownArray = readonly unknown[];

// re-export type-fest's EmptyObject as it is
export type { EmptyObject };

/**
 * Raw Cell Values are *always* strings. This represents the type of
 * data you'd find in a plaintext file where only strings are allowed.
 * This is the type of value you'd find in a CSV.
 *
 * Empty values are represented as empty strings, not null or undefined.
 */
export type RawCellValue = string;

/**
 * The standard representation of a row of raw data. It is a
 * record of strings (representing the fields) to RawCellValue.
 *
 * This is the most convenient and common way of representing raw
 * data, such as a parsed CSV row. However, it is not very memory
 * efficient, because each row contains the field names as keys.
 */
export type RawDataRow = Record<string, RawCellValue>;

/**
 * A row of data represented as an array of RawCellValue.
 * This is a less convenient but more memory-efficient representation of data,
 * rather than using records. It does not contain information about the
 * field names, it only contains the cell values.
 *
 * The Google Sheets API, for example, returns data rows in this format.
 */
export type RawDataArrayRow = RawCellValue[];

/** Public type for JSON literal. */
export type JSONLiteral = string | number | boolean | null;

/** A dataframe with unknown data in row format. */
export type UnknownDataFrame = Array<Record<string, unknown>>;

/** Matches any valid JSON value */
export type JSONValue =
  | JSONLiteral
  | { [key: string]: JSONValue }
  | JSONValue[];

/** Supported MIME types, keyed by a constant-style name. */
export const MIMEType = {
  // Text
  /** The `text/plain` MIME type. */
  TEXT_PLAIN: "text/plain",
  /** The `text/html` MIME type. */
  TEXT_HTML: "text/html",
  /** The `text/css` MIME type. */
  TEXT_CSS: "text/css",
  /** The `text/javascript` MIME type. */
  TEXT_JAVASCRIPT: "text/javascript",
  /** The `text/csv` MIME type. */
  TEXT_CSV: "text/csv",
  /** The `text/xml` MIME type. */
  TEXT_XML: "text/xml",
  /** The `text/markdown` MIME type. */
  TEXT_MARKDOWN: "text/markdown",

  // Application
  /** The `application/json` MIME type. */
  APPLICATION_JSON: "application/json",
  /** The `application/xml` MIME type. */
  APPLICATION_XML: "application/xml",
  /** The `application/javascript` MIME type. */
  APPLICATION_JAVASCRIPT: "application/javascript",
  /** The `application/ecmascript` MIME type. */
  APPLICATION_ECMASCRIPT: "application/ecmascript",
  /** The `application/x-www-form-urlencoded` MIME type. */
  APPLICATION_X_WWW_FORM_URLENCODED: "application/x-www-form-urlencoded",
  /** The `application/pdf` MIME type. */
  APPLICATION_PDF: "application/pdf",
  /** The `application/zip` MIME type. */
  APPLICATION_ZIP: "application/zip",
  /** The `application/x-7z-compressed` MIME type. */
  APPLICATION_X_7Z_COMPRESSED: "application/x-7z-compressed",
  /** The `application/gzip` MIME type. */
  APPLICATION_GZIP: "application/gzip",
  /** The `application/vnd.rar` MIME type. */
  APPLICATION_VND_RAR: "application/vnd.rar",
  /** The `application/vnd.apache.parquet` MIME type. */
  APPLICATION_PARQUET: "application/vnd.apache.parquet",

  // MS Office
  /** The `application/msword` MIME type. */
  APPLICATION_MS_WORD: "application/msword",
  /** The `application/vnd.ms-excel` MIME type. */
  APPLICATION_MS_EXCEL: "application/vnd.ms-excel",
  /** The `application/vnd.ms-powerpoint` MIME type. */
  APPLICATION_MS_POWERPOINT: "application/vnd.ms-powerpoint",
  /** The Office Open XML word processing document MIME type. */
  APPLICATION_OPENXML_WORD:
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  /** The Office Open XML spreadsheet MIME type. */
  APPLICATION_OPENXML_EXCEL:
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  /** The Office Open XML presentation MIME type. */
  APPLICATION_OPENXML_POWERPOINT:
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",

  // Open Office / LibreOffice
  /** The `application/vnd.oasis.opendocument.text` MIME type. */
  APPLICATION_OASIS_ODT: "application/vnd.oasis.opendocument.text",
  /** The `application/vnd.oasis.opendocument.spreadsheet` MIME type. */
  APPLICATION_OASIS_ODS: "application/vnd.oasis.opendocument.spreadsheet",
  /** The `application/vnd.oasis.opendocument.presentation` MIME type. */
  APPLICATION_OASIS_ODP: "application/vnd.oasis.opendocument.presentation",

  // Google Sheets
  /** The `application/vnd.google-apps.audio` MIME type. */
  APPLICATION_GOOGLE_AUDIO: "application/vnd.google-apps.audio",
  /** The `application/vnd.google-apps.document` MIME type. */
  APPLICATION_GOOGLE_DOCUMENT: "application/vnd.google-apps.document",
  /** The `application/vnd.google-apps.drive-sdk` MIME type. */
  APPLICATION_GOOGLE_DRIVE_SDK: "application/vnd.google-apps.drive-sdk",
  /** The `application/vnd.google-apps.drawing` MIME type. */
  APPLICATION_GOOGLE_DRAWING: "application/vnd.google-apps.drawing",
  /** The `application/vnd.google-apps.file` MIME type. */
  APPLICATION_GOOGLE_FILE: "application/vnd.google-apps.file",
  /** The `application/vnd.google-apps.folder` MIME type. */
  APPLICATION_GOOGLE_FOLDER: "application/vnd.google-apps.folder",
  /** The `application/vnd.google-apps.form` MIME type. */
  APPLICATION_GOOGLE_FORM: "application/vnd.google-apps.form",
  /** The `application/vnd.google-apps.fusiontable` MIME type. */
  APPLICATION_GOOGLE_FUSIONTABLE: "application/vnd.google-apps.fusiontable",
  /** The `application/vnd.google-apps.jam` MIME type. */
  APPLICATION_GOOGLE_JAM: "application/vnd.google-apps.jam",
  /** The `application/vnd.google-apps.mail-layout` MIME type. */
  APPLICATION_GOOGLE_MAIL_LAYOUT: "application/vnd.google-apps.mail-layout",
  /** The `application/vnd.google-apps.map` MIME type. */
  APPLICATION_GOOGLE_MAP: "application/vnd.google-apps.map",
  /** The `application/vnd.google-apps.photo` MIME type. */
  APPLICATION_GOOGLE_PHOTO: "application/vnd.google-apps.photo",
  /** The `application/vnd.google-apps.presentation` MIME type. */
  APPLICATION_GOOGLE_PRESENTATION: "application/vnd.google-apps.presentation",
  /** The `application/vnd.google-apps.script` MIME type. */
  APPLICATION_GOOGLE_SCRIPT: "application/vnd.google-apps.script",
  /** The `application/vnd.google-apps.shortcut` MIME type. */
  APPLICATION_GOOGLE_SHORTCUT: "application/vnd.google-apps.shortcut",
  /** The `application/vnd.google-apps.site` MIME type. */
  APPLICATION_GOOGLE_SITE: "application/vnd.google-apps.site",
  /** The `application/vnd.google-apps.spreadsheet` MIME type. */
  APPLICATION_GOOGLE_SPREADSHEET: "application/vnd.google-apps.spreadsheet",
  /** The `application/vnd.google-apps.unknown` MIME type. */
  APPLICATION_GOOGLE_UNKNOWN: "application/vnd.google-apps.unknown",
  /** The `application/vnd.google-apps.vid` MIME type. */
  APPLICATION_GOOGLE_VID: "application/vnd.google-apps.vid",
  /** The `application/vnd.google-apps.video` MIME type. */
  APPLICATION_GOOGLE_VIDEO: "application/vnd.google-apps.video",

  // Images
  /** The `image/jpeg` MIME type. */
  IMAGE_JPEG: "image/jpeg",
  /** The `image/png` MIME type. */
  IMAGE_PNG: "image/png",
  /** The `image/gif` MIME type. */
  IMAGE_GIF: "image/gif",
  /** The `image/webp` MIME type. */
  IMAGE_WEBP: "image/webp",
  /** The `image/svg+xml` MIME type. */
  IMAGE_SVG_XML: "image/svg+xml",
  /** The `image/bmp` MIME type. */
  IMAGE_BMP: "image/bmp",
  /** The `image/tiff` MIME type. */
  IMAGE_TIFF: "image/tiff",

  // Audio
  /** The `audio/mpeg` MIME type. */
  AUDIO_MPEG: "audio/mpeg",
  /** The `audio/ogg` MIME type. */
  AUDIO_OGG: "audio/ogg",
  /** The `audio/wav` MIME type. */
  AUDIO_WAV: "audio/wav",
  /** The `audio/webm` MIME type. */
  AUDIO_WEBM: "audio/webm",

  // Video
  /** The `video/mp4` MIME type. */
  VIDEO_MP4: "video/mp4",
  /** The `video/webm` MIME type. */
  VIDEO_WEBM: "video/webm",
  /** The `video/ogg` MIME type. */
  VIDEO_OGG: "video/ogg",
  /** The `video/x-msvideo` MIME type. */
  VIDEO_X_MSVIDEO: "video/x-msvideo",

  // Fonts
  /** The `font/ttf` MIME type. */
  FONT_TTF: "font/ttf",
  /** The `font/otf` MIME type. */
  FONT_OTF: "font/otf",
  /** The `font/woff` MIME type. */
  FONT_WOFF: "font/woff",
  /** The `font/woff2` MIME type. */
  FONT_WOFF2: "font/woff2",
} as const;

/** One of the values of `MIMEType`. */
export type MIMEType = (typeof MIMEType)[keyof typeof MIMEType];

/** A type that can be used to create a branded type. */
export type Brand<T, B extends string> = T & { __brand: B };

// TODO(jpsyx): move this to avandar/react-state when we have a useExternalStore
// wrapper and move `createExternalStore` there.
/**
 * Interface for an external store that can be used with React's
 * `useSyncExternalStore`.
 *
 * @see {@link https://react.dev/reference/react/useSyncExternalStore}
 */
export type IExternalStore<T> = {
  /**
   * Subscribes to the store. This callback will be provided by
   * React's `useSyncExternalStore`. When the store changes, we should call
   * this callback for all subscribers. It is the responsibility of the store
   * to call this callback when the store changes.
   *
   * When this callback is fired, it will cause React to re-call
   * `getSnapshot` (the second argument to `useSyncExternalStore`),
   * and (if needed) re-render the component that is using
   * `useSyncExternalStore`.
   *
   * @example
   * function MyComponent() {
   *   const myStoredValue = useSyncExternalStore(
   *     store.subscribe,
   *     store.getSnapshot,
   *     store.getServerSnapshot,
   *   );
   *   return <div>{myStoredValue}</div>;
   * }
   *
   * @param onStoreChange - The callback to subscribe to the store.
   * @returns A function to unsubscribe from the store.
   */
  subscribe: (onStoreChange: () => void) => () => void;

  /**
   * Returns the current snapshot of the store.
   * @returns The current snapshot of the store.
   */
  getSnapshot: () => T;

  /**
   * Returns an initial snapshot of the data in the store.
   *
   * This is optional, and only needed for server rendering and during hydration
   * of server-rendered content on the client.
   *
   * The server snapshot must be the same between the client and the server.
   *
   * @returns The server snapshot of the store.
   */
  getServerSnapshot?: () => T;
};
