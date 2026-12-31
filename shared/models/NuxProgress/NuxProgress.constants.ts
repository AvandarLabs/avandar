/**
 * The four milestones of the `first_data_page` tutorial, in the order a user
 * walks them. Order is meaningful: `getFirstUnfinishedMilestoneKey` and the
 * auto-check both read this array positionally.
 */
export const NUX_MILESTONE_KEYS = [
  "add_dataset",
  "run_query",
  "build_data_page",
  "share_data_page",
] as const;

/**
 * The only tutorial that ships. `user_nux_progress` is keyed on
 * (user_id, tutorial_key) so a catalog is additive later.
 */
export const FIRST_DATA_PAGE_TUTORIAL_KEY = "first_data_page";

/**
 * Every value of the `nux_status` database enum, in lifecycle order.
 *
 * Declared as runtime values so the row parser can validate against the same
 * source the `NuxStatus` type is checked against, rather than a second
 * hand-copied list that can drift from the enum.
 */
export const NUX_STATUSES = [
  "not_started",
  "in_progress",
  "completed",
  "dismissed",
] as const;
