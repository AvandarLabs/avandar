/**
 * The action type for the ResponseObject.
 *
 * API documentation here:
 * https://developers.google.com/workspace/drive/picker/reference/picker.action
 */
export const GPickerAction = {
  /** User canceled the Google Picker dialog.  */
  CANCEL: "cancel",
  /** User has chosen at least one item. */
  PICKED: "picked",
  /** The Google Picker dialog has encountered an error. */
  ERROR: "error",
} as const;

/** One of the values of `GPickerAction`. */
export type GPickerAction = (typeof GPickerAction)[keyof typeof GPickerAction];

/**
 * Audience is an enumerated type used to describe the audience of the
 * DocumentObject.
 *
 * API documentation here:
 * https://developers.google.com/workspace/drive/picker/reference/picker.audience
 */
export const GPickerAudience = {
  LIMITED: "limited",
  DOMAIN_PUBLIC: "domainPublic",
  PUBLIC: "public",
  OWNER_ONLY: "ownerOnly",
} as const;

/** One of the values of `GPickerAudience`. */
export type GPickerAudience =
  (typeof GPickerAudience)[keyof typeof GPickerAudience];

/**
 * DocsViewMode is an enumerated type for displaying data within a
 * DocsView.
 * Use these values in calls to DocsView.setMode.
 * If using a scope other than https://www.googleapis.com/auth/drive
 * or https://www.googleapis.com/auth/drive.readonly, it is recommended
 * to use DocsViewMode.LIST as the user has not granted access to
 * thumbnails.
 *
 * API documentation here:
 * https://developers.google.com/workspace/drive/picker/reference/picker.docsviewmode
 */
export const GPickerDocsViewMode = {
  /** Display documents in a thumbnail grid. */
  GRID: "grid",
  /** Display documents in a detailed list. */
  LIST: "list",
} as const;

/** One of the values of `GPickerDocsViewMode`. */
export type GPickerDocsViewMode =
  (typeof GPickerDocsViewMode)[keyof typeof GPickerDocsViewMode];

/**
 * Document is an enumerated type used to describe the fields of a
 * DocumentObject.
 *
 * API documentation here:
 * https://developers.google.com/workspace/drive/picker/reference/picker.document
 */
export const GPickerDocument = {
  ADDRESS_LINES: "addressLines",
  AUDIENCE: "audience",
  DESCRIPTION: "description",
  DURATION: "duration",
  EMBEDDABLE_URL: "embedUrl",
  ICON_URL: "iconUrl",
  ID: "id",
  IS_NEW: "isNew",
  LAST_EDITED_UTC: "lastEditedUtc",
  LATITUDE: "latitude",
  LONGITUDE: "longitude",
  MIME_TYPE: "mimeType",
  NAME: "name",
  NUM_CHILDREN: "numChildren",
  PARENT_ID: "parentId",
  PHONE_NUMBERS: "phoneNumbers",
  READ_ONLY: "readOnly",
  SERVICE_ID: "serviceId",
  THUMBNAILS: "thumbnails",
  TYPE: "type",
  URL: "url",
  VERSION: "version",
} as const;

/** One of the values of `GPickerDocument`. */
export type GPickerDocument =
  (typeof GPickerDocument)[keyof typeof GPickerDocument];

/**
 * Feature is an enumerated type, for turning on/off features for various
 * views. Use these values in calls to PickerBuilder.enableFeature and
 * PickerBuilder.disableFeature.
 *
 * API documentation here:
 * https://developers.google.com/workspace/drive/picker/reference/picker.feature
 */
export const GPickerFeature = {
  /**
   * Show only documents owned by the user when showing items from Google
   * Drive.
   */
  MINE_ONLY: "mineOnly",

  /** Allow user to choose more than one item. */
  MULTISELECT_ENABLED: "multiselectEnabled",

  /**
   * Hide the navigation pane. If the navigation pane is hidden, users can
   * only select from the first view chosen.
   */
  NAV_HIDDEN: "navHidden",

  /**
   * For photo uploads, controls whether per-photo DocumentObject (as
   * opposed to per-album) DocumentObject is enabled.
   */
  SIMPLE_UPLOAD_ENABLED: "simpleUploadEnabled",
} as const;

/** One of the values of `GPickerFeature`. */
export type GPickerFeature =
  (typeof GPickerFeature)[keyof typeof GPickerFeature];

/**
 * Response is an enumerated type used to describe the fields of
 * a ResponseObject.
 *
 * API documentation here:
 * https://developers.google.com/workspace/drive/picker/reference/picker.response
 */
export const GPickerResponse = {
  ACTION: "action",
  DOCUMENTS: "docs",
  PARENTS: "parents",
  VIEW: "viewToken",
} as const;

/** One of the values of `GPickerResponse`. */
export type GPickerResponse =
  (typeof GPickerResponse)[keyof typeof GPickerResponse];

/**
 * ServiceId is an enumerated type used to describe the service the
 * item was selected from.
 *
 * API documentation here:
 * https://developers.google.com/workspace/drive/picker/reference/picker.serviceid
 */
export const GPickerServiceId = {
  DOCS: "docs",
} as const;

/** One of the values of `GPickerServiceId`. */
export type GPickerServiceId =
  (typeof GPickerServiceId)[keyof typeof GPickerServiceId];

/**
 * Thumbnail is an enumerated type used to describe the fields of
 * a ThumbnailObject.
 *
 * API documentation here:
 * https://developers.google.com/workspace/drive/picker/reference/picker.thumbnail
 */
export const GPickerThumbnail = {
  TYPE: "type",
  URL: "url",
  HEIGHT: "height",
  WIDTH: "width",
} as const;

/** One of the values of `GPickerThumbnail`. */
export type GPickerThumbnail =
  (typeof GPickerThumbnail)[keyof typeof GPickerThumbnail];

/**
 * The type of the selected item.
 *
 * API documentation here:
 * https://developers.google.com/workspace/drive/picker/reference/picker.type
 */
export const GPickerType = {
  DOCUMENT: "document",
  PHOTO: "photo",
  VIDEO: "video",
} as const;

/** One of the values of `GPickerType`. */
export type GPickerType = (typeof GPickerType)[keyof typeof GPickerType];

/**
 * ViewId is an enumerated type for the various views available in
 * the Picker. Use these values in calls to DocsView and PickerBuilder.
 *
 * API documentation here:
 * https://developers.google.com/workspace/drive/picker/reference/picker.viewid
 */
export const GPickerViewId = {
  /** All Google Drive document types. */
  DOCS: "all",
  /** Google Drive photos. */
  DOCS_IMAGES: "docs-images",
  /** Google Drive photos and videos. */
  DOCS_IMAGES_AND_VIDEOS: "docs-images-and-videos",
  /** Google Drive videos. */
  DOCS_VIDEOS: "docs-videos",
  /** Google Drive Documents. */
  DOCUMENTS: "documents",
  /** Google Drive Drawings. */
  DRAWINGS: "drawings",
  /** Google Drive Folders. */
  FOLDERS: "folders",
  /** Google Drive Forms. */
  FORMS: "forms",
  /** PDF files stored in Google Drive. */
  PDFS: "pdfs",
  /** Google Drive Presentations. */
  PRESENTATIONS: "presentations",
  /** Google Drive Spreadsheets. */
  SPREADSHEETS: "spreadsheets",
} as const;

/** One of the values of `GPickerViewId`. */
export type GPickerViewId = (typeof GPickerViewId)[keyof typeof GPickerViewId];

/**
 * ViewToken is an enumerated type used to describe the elements of
 * a ResponseObject.viewToken.
 *
 * API documentation here:
 * https://developers.google.com/workspace/drive/picker/reference/picker.viewtoken
 */
export enum GPickerViewToken {
  VIEW_ID = 0,
  LABEL = 1,
  VIEW_OPTIONS = 2,
}
