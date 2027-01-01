import type { Dashboard } from "$/models/Dashboard/Dashboard";

/** Thrown when publish settings changed or the page is no longer writable. */
export class PublishSettingsConflictError extends Error {
  constructor(readonly dashboardId: Dashboard.Id) {
    super(
      "Publish settings could not be saved because the page changed or access changed.",
    );
    this.name = "PublishSettingsConflictError";
  }
}
