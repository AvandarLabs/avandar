import {
  PolarProductMetadataSchema,
  PolarSubscriptionMetadataSchema,
} from "@sbfn/polar-public/PolarEventDataSchemas.ts";
import { Subscription } from "$/models/Subscription/Subscription.ts";
import type { AvaSupabaseClient } from "@sbfn/_shared/supabase.ts";
import type { Subscription as PolarSubscription } from "npm:@polar-sh/sdk@0.41.5/models/components/subscription.js";

/** Persists a Polar subscription update onto the matching DB row. */
export async function updateSubscriptionRowFromPolar(options: {
  supabaseAdminClient: AvaSupabaseClient;
  updatedSubscription: PolarSubscription;
}): Promise<void> {
  const { supabaseAdminClient, updatedSubscription } = options;
  const { status, product, customer } = updatedSubscription;
  const productMetadata = PolarProductMetadataSchema.parse(product.metadata);
  const metadata = PolarSubscriptionMetadataSchema.parse(
    updatedSubscription.metadata,
  );
  const featurePlan = productMetadata.featurePlanType;

  await supabaseAdminClient
    .from("subscriptions")
    .update({
      polar_product_id: product.id,
      subscription_owner_id: metadata.userId,
      workspace_id: metadata.workspaceId,
      subscription_status: status,
      feature_plan_type: featurePlan,
      started_at: updatedSubscription.startedAt?.toISOString(),
      ends_at: updatedSubscription.endsAt?.toISOString(),
      ended_at: updatedSubscription.endedAt?.toISOString(),
      polar_customer_email: customer.email,
      polar_customer_id: customer.id,
      ...Subscription.computeSubscriptionLimitsForDB({
        featurePlan,
        numSeats: updatedSubscription.seats ?? 1,
      }),
    })
    .eq("polar_subscription_id", updatedSubscription.id)
    .throwOnError();
}
