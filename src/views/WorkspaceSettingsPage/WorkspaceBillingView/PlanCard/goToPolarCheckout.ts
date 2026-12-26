import { navigateToExternalUrl } from "@avandar/browser-utils";
import { APIClient } from "@/clients/APIClient";
import type { UserId } from "$/models/User/User.types";
import type { Workspace } from "$/models/Workspace/Workspace";

/** The inputs for starting a Polar checkout from a plan card. */
export type GoToPolarCheckoutOptions = {
  polarProductId: string;
  userId: UserId;
  workspaceId: Workspace.Id;
  returnURL: string;

  /**
   * The URL to redirect to after the checkout is completed.
   * If you append the parameter `checkout_id={CHECKOUT_ID}` to the URL then
   * Polar will fill this in with the checkout ID.
   */
  successURL: string;

  /**
   * The email that will be stored in Polar as the customer's email. If a user
   * already has a subscription, this should be the same as the user's email.
   */
  checkoutEmail: string;

  /**
   * This is required for paid plans. For the free plan, this should not get
   * set.
   */
  numSeats?: number;

  /**
   * The ID of the current Polar subscription if we are upgrading from a free
   * plan to a paid plan.
   */
  currentPolarSubscriptionId: string | undefined;

  /**
   * The ID of the current customer in Polar (if they already exist)
   * to make sure we link the checkout to the same customer in Polar.
   */
  currentCustomerId: string | undefined;
};

/** Go to polar checkout available to plan card callers. */
export async function goToPolarCheckout({
  returnURL,
  successURL,
  polarProductId,
  userId,
  workspaceId,
  numSeats,
  checkoutEmail,
  currentPolarSubscriptionId,
  currentCustomerId,
}: GoToPolarCheckoutOptions): Promise<void> {
  const { checkoutURL } = await APIClient.get({
    route: "subscriptions/checkout-url/:productId",
    pathParams: {
      productId: polarProductId,
    },
    queryParams: {
      successURL,
      returnURL,
      checkoutEmail,
      numSeats,
      userId,
      workspaceId,
      currentPolarSubscriptionId: currentPolarSubscriptionId ?? undefined,
      currentCustomerId: currentCustomerId ?? undefined,
    },
  });
  navigateToExternalUrl(checkoutURL);
}
