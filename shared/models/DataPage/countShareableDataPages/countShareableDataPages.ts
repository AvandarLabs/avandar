import { prop } from "@avandar/utils";
import type { DataPageVisibility } from "$/models/DataPage/DataPage.types.ts";

/** The minimum a data page row must carry for the count to judge it. */
type ShareableDataPageCandidate = {
  id: string;
  ownerId: string;
  visibility: DataPageVisibility;
  isRestricted: boolean;
};

/** The minimum a `resource_shares` row must carry for the count to judge it. */
type ShareableDataPageShare = {
  resourceId: string;
  principalType: string;
  principalId: string | null;
};

/**
 * How many of the given data pages count against
 * `subscriptions.max_shareable_data_pages_allowed`.
 *
 * A data page counts when somebody other than its owner can reach it:
 *
 *   draft                        -> no, nobody outside its editors can open it
 *   workspace + private to owner -> no, every non-owner share was revoked
 *   workspace + shared           -> yes
 *   public                       -> yes, ALWAYS
 *
 * The unconditional `public` arm is load-bearing. A public data page is
 * world-readable through the anon policy regardless of its share rows, so
 * letting `is_restricted` hide it from the count would let a free workspace
 * publish unlimited data pages to the open internet.
 *
 * This exists as a pure function, rather than inline in the edge function that
 * needs it, because it is one half of a rule that is written twice: Postgres
 * cannot call TypeScript, so `public.util__data_page_counts_as_shareable` in
 * `supabase/schemas/18.entitlements.data_pages.sql` states the same rule in
 * SQL. Nothing type-checks, lints or runs `supabase/functions`, so logic left
 * there is unpinned and free to drift away from the SQL. Living here it is
 * pinned by vitest, the mirror of the pgTAP coverage on the SQL side. Change
 * one and you must change the other.
 *
 * @param options.data pages Every non-draft data page is enough; drafts are
 *   accepted and ignored, so the caller may pass a whole workspace.
 * @param options.shares Share rows for those data pages. A row whose
 *   `principalType` is `user` and whose `principalId` is the data page's own
 *   owner does not make the data page shared, matching
 *   `public.util__has_non_owner_share`.
 * @returns The number of data pages reachable by somebody other than their
 *   owner.
 */
export function countShareableDataPages(
  options: Readonly<{
    dataPages: readonly ShareableDataPageCandidate[];
    shares: readonly ShareableDataPageShare[];
  }>,
): number {
  const { dataPages, shares } = options;

  const ownerIdByDataPageId = new Map(
    dataPages.map((dataPage) => {
      return [dataPage.id, dataPage.ownerId];
    }),
  );

  // A share only lifts a data page out of "private to its owner" when it names
  // somebody else. `resource_shares` can hold a row naming the owner (nothing
  // in the schema forbids it), and the SQL side drops those, so we must too.
  const nonOwnerSharedIds = new Set(
    shares
      .filter((share) => {
        return (
          share.principalType !== "user" ||
          share.principalId !== ownerIdByDataPageId.get(share.resourceId)
        );
      })
      .map(prop("resourceId")),
  );

  return dataPages.filter((dataPage) => {
    return (
      dataPage.visibility === "public" ||
      (dataPage.visibility === "workspace" &&
        (!dataPage.isRestricted || nonOwnerSharedIds.has(dataPage.id)))
    );
  }).length;
}
