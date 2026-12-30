/** All persisted data page publication states. */
export const DATA_PAGE_VISIBILITIES = ["draft", "workspace", "public"] as const;

/** All durable data page snapshot transition states. */
export const DATA_PAGE_SNAPSHOT_TRANSITION_KINDS = [
  "publish",
  "abort_publish",
  "unpublish",
  "delete",
] as const;
