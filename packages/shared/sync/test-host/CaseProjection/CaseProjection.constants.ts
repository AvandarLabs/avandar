/** Event kinds represented in the case activity projection. */
export const CASE_ACTIVITY_EVENT_KINDS = [
  "comment_created",
  "comment_edited",
  "comment_deleted",
] as const;
/** Origins represented in the case activity projection. */
export const CASE_ACTIVITY_EVENT_SOURCES = ["avandar", "external"] as const;
