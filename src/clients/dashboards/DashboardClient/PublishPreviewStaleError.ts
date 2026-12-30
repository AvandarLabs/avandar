import type { Dashboard } from "$/models/Dashboard/Dashboard";

/** Raised when the dashboard or its planned data changed after preview. */
export class PublishPreviewStaleError extends Error {
  readonly dashboardId: Dashboard.Id;

  constructor(dashboardId: Dashboard.Id) {
    super("Dashboard changed after the publish preview was reviewed.");
    this.name = "PublishPreviewStaleError";
    this.dashboardId = dashboardId;
  }
}
