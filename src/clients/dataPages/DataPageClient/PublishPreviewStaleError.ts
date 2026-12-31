import type { DataPage } from "$/models/DataPage/DataPage";

/** Raised when the data page or its planned data changed after preview. */
export class PublishPreviewStaleError extends Error {
  readonly dataPageId: DataPage.Id;

  constructor(dataPageId: DataPage.Id) {
    super("Dashboard changed after the publish preview was reviewed.");
    this.name = "PublishPreviewStaleError";
    this.dataPageId = dataPageId;
  }
}
