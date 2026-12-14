import type { UserId } from "$/models/User/User.types.ts";
import type { Enums } from "$/types/database.types.ts";
import type { UUID } from "@avandar/utils";

/** Public type for feature plan type. */
export type FeaturePlanType = Enums<"subscriptions__feature_plan_type">;
/** Public type for polar customer ID. */
export type PolarCustomerId = UUID<"PolarCustomer">;
/** Public type for polar product ID. */
export type PolarProductId = UUID<"PolarProduct">;
/** Polar subscription id when billed through Polar. */
export type SubscriptionPolarId = UUID<"PolarSubscription">;
/** Primary key of the `subscriptions` table in Supabase. */
export type SubscriptionId = UUID<"Subscription">;
/** Public type for subscription status. */
export type SubscriptionStatus = Enums<"subscriptions__status">;
/**
 * A capability a workspace's subscription either grants or withholds. Each one
 * names a `subscriptions` column the plan gates, so the UI and the database
 * refer to the same set of gates.
 */
export type SubscriptionPermission =
  | "can_add_datasets"
  | "can_invite_users"
  | "can_publish_shareable_dashboard";

/**
 * Workspace feature plan resolution. `no_subscription` means the workspace
 * has no `subscriptions` row yet; the UI must redirect or block on this
 * state because there's no plan to gate against.
 */
export type ResolvedFeaturePlanType =
  | { type: "plan"; featurePlanType: FeaturePlanType }
  | { type: "no_subscription" };

/** Public type for subscription read. */
export type SubscriptionRead = {
  /** Primary key for this subscription row in Avandar. */
  id: SubscriptionId;
  /**
   * Polar subscription id when the row is linked to Polar; undefined for
   * native free subscriptions.
   */
  polarSubscriptionId: SubscriptionPolarId | undefined;
  workspaceId: UUID<"Workspace">;
  subscriptionOwnerId: UserId;
  createdAt: Date;
  updatedAt: Date;
  endsAt: Date | undefined;
  endedAt: Date | undefined;
  startedAt: Date | undefined;
  polarProductId: PolarProductId | undefined;
  polarCustomerEmail: string | undefined;
  polarCustomerId: PolarCustomerId | undefined;
  featurePlanType: FeaturePlanType;
  subscriptionStatus: SubscriptionStatus;
  maxSeatsAllowed: number;
  maxDatasetsAllowed: number | undefined;
  maxDashboardsAllowed: number | undefined;
  maxShareableDashboardsAllowed: number | undefined;
  currentPeriodStart: Date | undefined;
  currentPeriodEnd: Date | undefined;
};
