import type { PublishSliceConfig } from "$/models/DataPage/publishing/PublishSliceConfig/PublishSliceConfig.ts";
import type { Dataset } from "$/models/datasets/Dataset/Dataset.ts";

/** Internal shape backing `PublishSettings.T`. */
export type PublishSettingsRead = {
  /** Version of this shape. Raised when an older app must not publish. */
  version: 1;
  /** What to publish from each dataset. A dataset not listed uses the default. */
  slices: Record<Dataset.Id, PublishSliceConfig.T>;
};

/** Internal union backing `PublishSettings.ReadResult`. */
export type PublishSettingsReadResult =
  | { status: "ready"; settings: PublishSettingsRead }
  | { status: "unreadable"; reason: "newer_version" | "invalid" };
