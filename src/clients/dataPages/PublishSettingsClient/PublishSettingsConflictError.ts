import type { DataPage } from "$/models/DataPage/DataPage";

/** Thrown when publish settings changed or the page is no longer writable. */
export class PublishSettingsConflictError extends Error {
  constructor(readonly dataPageId: DataPage.Id) {
    super(
      "Publish settings could not be saved because the page changed or access changed.",
    );
    this.name = "PublishSettingsConflictError";
  }
}
