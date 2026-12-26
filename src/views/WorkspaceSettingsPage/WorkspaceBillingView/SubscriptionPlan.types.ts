import type {
  BasicPlanConfig,
  FreePlanConfig,
  PremiumPlanConfig,
} from "$/config/FeaturePlansConfig";

/** Public type for free plan variants. */
export type FreePlanVariants = "free" | "custom";
/** Public type for paid plan variants. */
export type PaidPlanVariants = "month" | "year";

/** Public type for feature plan. */
export type FeaturePlan =
  | {
      type: "free";
      metadata: typeof FreePlanConfig;
    }
  | {
      type: "basic";
      metadata: typeof BasicPlanConfig;
    }
  | {
      type: "premium";
      metadata: typeof PremiumPlanConfig;
    };

/** Public type for subscription plan. */
export type SubscriptionPlan = {
  polarProductId: string;
  planFullName: string;
  description: string;
  isArchived: boolean;
  featurePlan: FeaturePlan;
} & (
  | {
      priceType: "free";
    }
  | {
      priceType: "custom"; // i.e. Pay What You Want
      planInterval: "month" | "year";
    }
  | {
      priceType: "seat_based";
      pricePerSeat: number;
      normalizedPricePerSeatPerMonth: number;
      priceCurrency: string;
      planInterval: "month" | "year";
    }
);

/** Public type for paid subscription plan group. */
export type PaidSubscriptionPlanGroup = {
  type: "paid";
  monthlyPlan: MonthlyPaidSeatsPlan;
  annualPlan: AnnualPaidSeatsPlan;
  featurePlan: FeaturePlan;
};

/** Public type for free subscription plan group. */
export type FreeSubscriptionPlanGroup = {
  type: "free";
  freePlan: FreePlan;
  payWhatYouWantPlan?: MonthlyPayWhatYouWantPlan;
  featurePlan: FeaturePlan;
};

/**
 * A plan group refers to a tuple of plans that represent the same benefits
 * (e.g. Basic or Premium) but differ in pricing.
 */
export type SubscriptionPlanGroup =
  | PaidSubscriptionPlanGroup
  | FreeSubscriptionPlanGroup;

/** Public type for monthly paid seats plan. */
export type MonthlyPaidSeatsPlan = SubscriptionPlan & {
  priceType: "seat_based";
  planInterval: "month";
};

/** Public type for annual paid seats plan. */
export type AnnualPaidSeatsPlan = SubscriptionPlan & {
  priceType: "seat_based";
  planInterval: "year";
};

/** Public type for free plan. */
export type FreePlan = SubscriptionPlan & {
  priceType: "free";
};

/** Public type for monthly pay what you want plan. */
export type MonthlyPayWhatYouWantPlan = SubscriptionPlan & {
  priceType: "custom";
  planInterval: "month";
};
