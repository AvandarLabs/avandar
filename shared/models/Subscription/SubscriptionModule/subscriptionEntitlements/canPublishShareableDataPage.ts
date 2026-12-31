import { getEffectiveEntitlementLimits } from "$/models/Subscription/SubscriptionModule/subscriptionEntitlements/getEffectiveEntitlementLimits.ts";
import type { SubscriptionRead } from "$/models/Subscription/Subscription.types.ts";

/**
 * Whether the workspace may make one MORE data page shareable.
 *
 * "Shareable" means reachable by someone other than the owner: published
 * publicly, or published to the workspace without being private to its
 * owner. The Postgres mirror of this rule is
 * `util__data_page_counts_as_shareable`, and the two are pinned separately.
 *
 * Callers must not ask this for a data page that ALREADY counts, since
 * republishing consumes no new allowance.
 */
export function canPublishShareableDataPage({
  subscription,
  numShareableDataPagesInWorkspace,
}: {
  subscription: SubscriptionRead | undefined;
  numShareableDataPagesInWorkspace: number;
}): boolean {
  if (subscription) {
    const { maxShareableDataPagesAllowed } =
      getEffectiveEntitlementLimits(subscription);
    return (
      maxShareableDataPagesAllowed === undefined ||
      numShareableDataPagesInWorkspace < maxShareableDataPagesAllowed
    );
  }
  return false;
}
