import { PATCH } from "@sbfn/_shared/MiniServer/MiniServer.ts";
import { PolarClient } from "@sbfn/_shared/PolarClient/PolarClient.ts";
import { updateSubscriptionRowFromPolar } from "@sbfn/subscriptions/services/updateSubscriptionRowFromPolar.ts";
import { z } from "zod";

/**
 * Update a subscription's subscribed-to product.
 *
 * This is used to update a subscription (e.g. to upgrade, downgrade, or
 * change a subscription from yearly to monthly).
 *
 * It calls Polar's Update Subscription endpoint.
 *
 * @param body - The body of the request.
 * @returns The response from the request.
 */
export const UpdateSubscriptionProduct = PATCH({
  path: "/:subscriptionId/product",
  schema: {
    // Polar subscription id (not the Supabase subscriptions.id row pk).
    subscriptionId: z.uuid(),
  },
})
  .bodySchema({
    newPolarProductId: z.string(),
  })
  .action(async ({ pathParams, body, supabaseAdminClient, user }) => {
    const { subscriptionId } = pathParams;
    const { newPolarProductId } = body;

    const { data: subscription } = await supabaseAdminClient
      .from("subscriptions")
      .select("*")
      .eq("polar_subscription_id", subscriptionId)
      .eq("subscription_owner_id", user.id)
      .single()
      .throwOnError();

    const polarSubscriptionId = subscription.polar_subscription_id;
    if (!polarSubscriptionId) {
      throw new Error("Subscription is missing Polar subscription id.");
    }

    const updatedSubscription = await PolarClient.updateSubscriptionProduct({
      subscriptionId: polarSubscriptionId,
      newProductId: newPolarProductId,
    });
    await updateSubscriptionRowFromPolar({
      supabaseAdminClient,
      updatedSubscription,
    });
    return { subscription };
  });
