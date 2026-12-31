import type { PublishSettings } from "$/models/DataPage/publishing/PublishSettings/PublishSettings";

/** Indicates that stored publish settings cannot be used by this app. */
export class PublishSettingsUnreadableError extends Error {
  constructor(
    readonly reason: Extract<
      PublishSettings.ReadResult,
      { status: "unreadable" }
    >["reason"],
  ) {
    super("Publish settings cannot be read by this app.");
    this.name = "PublishSettingsUnreadableError";
  }
}
