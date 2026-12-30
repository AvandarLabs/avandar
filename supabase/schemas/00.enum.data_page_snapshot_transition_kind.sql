/**
 * The claim a data page holds while its snapshot objects and its `visibility`
 * are being moved into agreement. A data page is idle when
 * `data_pages.snapshot_transition_kind` is null.
 *
 * Enum values:
 *
 * `publish` - Staging a new snapshot generation for the audience named by
 *  `snapshot_transition_target_visibility`.
 *
 * `abort_publish` - Fences an abandoned `publish` so its staged generation
 *  can be cleaned up, restoring the prior visibility and revision.
 *
 * `unpublish` - Withdrawing a published data page.
 *
 * `delete` - Removing the snapshot objects and then the row. Not terminal: it
 *  settles like `unpublish`, so an abandoned delete leaves a usable draft
 *  rather than an unrepairable row.
 *
 * Which values may be claimed from idle, and which only as a fence over an
 * existing claim, is defined by `private.data_pages__snapshot_claim_is_valid`
 * and `private.data_pages__snapshot_progress_is_valid`.
 *
 * Note: Keep new values at the end. Moving one is not a rename, it forces a
 * full rebuild of the type and a rewrite of every column using it.
 */
create type public.data_page_snapshot_transition_kind as enum(
  'publish',
  'abort_publish',
  'unpublish',
  'delete'
);
