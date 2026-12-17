/** The one Polar call a revoker makes. */
export type PolarSubscriptionsApi = Readonly<{
  revoke: (request: { id: string }) => Promise<unknown>;
}>;

/**
 * Polar error names that mean the subscription is already gone or canceled.
 * The SDK sets each error's `name` to its class name.
 */
const ALREADY_REVOKED_ERROR_NAMES: ReadonlySet<string> = new Set([
  "ResourceNotFound",
  "AlreadyCanceledSubscription",
]);

/**
 * Creates the function a user deletion calls to revoke a Polar subscription.
 *
 * "Not found" and "already canceled" count as revoked, so rerunning a
 * deletion that already revoked a subscription does not stall on it.
 *
 * @param options.getSubscriptionsApi Called on each revoke rather than up
 * front, so a user with no Polar-billed subscription never needs Polar
 * credentials.
 */
export function createPolarSubscriptionRevoker(
  options: Readonly<{ getSubscriptionsApi: () => PolarSubscriptionsApi }>,
): (polarSubscriptionId: string) => Promise<void> {
  return async (polarSubscriptionId) => {
    try {
      await options.getSubscriptionsApi().revoke({ id: polarSubscriptionId });
    } catch (error: unknown) {
      if (
        error instanceof Error &&
        ALREADY_REVOKED_ERROR_NAMES.has(error.name)
      ) {
        return;
      }
      throw error;
    }
  };
}
