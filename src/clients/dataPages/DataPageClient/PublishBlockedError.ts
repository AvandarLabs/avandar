import type { PublishBlocker } from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets.types";

/** Carries the planner's blockers for a publish dialog to explain. */
export class PublishBlockedError extends Error {
  constructor(readonly blockers: readonly PublishBlocker[]) {
    super("Dashboard publication requires changes to its publish settings.");
    this.name = "PublishBlockedError";
  }
}
