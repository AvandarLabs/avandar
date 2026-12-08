/* oxlint-disable typescript/no-namespace, import/export */
import type {
  FeaturePlanType as SubscriptionFeaturePlanType,
  SubscriptionId,
  SubscriptionPermission,
  PolarCustomerId as SubscriptionPolarCustomerId,
  SubscriptionPolarId,
  SubscriptionRead,
} from "$/models/Subscription/Subscription.types.ts";

export { SubscriptionModule as Subscription } from "$/models/Subscription/SubscriptionModule/SubscriptionModule.ts";
/** Subscription available to subscription callers. */
export namespace Subscription {
  /** Public type for t. */
  export type T = SubscriptionRead;

  /** Polar subscription id (Polar-backed subscription route params). */
  export type PolarId = SubscriptionPolarId;

  /** Polar customer id (Polar-backed subscription route params). */
  export type PolarCustomerId = SubscriptionPolarCustomerId;

  /** Supabase `subscriptions.id` primary key. */
  export type Id = SubscriptionId;
  /** Public type for feature plan type. */
  export type FeaturePlanType = SubscriptionFeaturePlanType;
  /** Public type for permission. */
  export type Permission = SubscriptionPermission;
}
