import { PATCH } from "@sbfn/_shared/MiniServer/MiniServer.ts";
import { PolarClient } from "@sbfn/_shared/PolarClient/PolarClient.ts";
import { updateSubscriptionRowFromPolar } from "@sbfn/subscriptions/services/updateSubscriptionRowFromPolar.ts";
import { z } from "zod";

/**
 * Update a subscription's seat count.
 *
 * Reads the current `max_seats_allowed` from the DB and computes the new
 * total seat count to send to Polar. The DB is updated immediately so we
 * don't have to wait for the webhook.
 *
 * @param body - The body of the request.
 * @returns The response from the request.
 */
export const UpdateSubscriptionSeats = PATCH({
  path: "/:subscriptionId/seats",
  schema: {
    // Polar subscription id (not the Supabase subscriptions.id row pk).
    subscriptionId: z.uuid(),
  },
})
  .bodySchema({
    seatsToAdd: z.number().int().min(1),
  })
  .action(async ({ pathParams, body, supabaseAdminClient, user }) => {
    const { subscriptionId } = pathParams;
    const { seatsToAdd } = body;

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

    const newTotalSeats = subscription.max_seats_allowed + seatsToAdd;
    const updatedSubscription = await PolarClient.updateSubscriptionSeats({
      subscriptionId: polarSubscriptionId,
      newTotalSeats,
    });
    await updateSubscriptionRowFromPolar({
      supabaseAdminClient,
      updatedSubscription,
    });
    return { subscription };
  });
