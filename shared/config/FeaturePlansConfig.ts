// TODO(jpsyx): Eventually this should not exist hardcoded here. This data
// should be managed externally in Supabase.
type FeaturePlan = "free" | "basic" | "premium";

type PlanConfig = {
  featurePlan: FeaturePlan;
  featurePlanName: string;
  features: readonly string[];
  isRecommendedPlan: boolean;
};

/** Free plan config available to config callers. */
export const FreePlanConfig = {
  /** Feature plan exposed by `FreePlanConfig`. */
  featurePlan: "free",
  /** Feature plan name exposed by `FreePlanConfig`. */
  featurePlanName: "Avandar Free",
  /** Features exposed by `FreePlanConfig`. */
  features: [
    "You can invite 1 additional team member into your workspace",
    "Add up to 5 data sources",
    "Create up to 5 dashboards",
    "Limited to 1 shareable or public dashboard",
    "Limited AI usage",
  ],
  /** Checks whether recommended plan applies. */
  isRecommendedPlan: false,
} as const satisfies PlanConfig;

/** Basic plan config available to config callers. */
export const BasicPlanConfig: PlanConfig = {
  /** Feature plan exposed by `BasicPlanConfig`. */
  featurePlan: "basic",
  /** Feature plan name exposed by `BasicPlanConfig`. */
  featurePlanName: "Avandar Starter",
  /** Features exposed by `BasicPlanConfig`. */
  features: [
    "Everything in the free plan",
    "Unlimited team members for your workspace",
    "Add up to 10 data sources, plus 5 data sources per additional team member",
    "Unlimited internal, shareable, and public dashboards",
    "Limited maximum data size per dashboard",
    "Extended AI usage",
  ],
  /** Checks whether recommended plan applies. */
  isRecommendedPlan: false,
} as const satisfies PlanConfig;

/** Premium plan config available to config callers. */
export const PremiumPlanConfig: PlanConfig = {
  /** Feature plan exposed by `PremiumPlanConfig`. */
  featurePlan: "premium",
  /** Feature plan name exposed by `PremiumPlanConfig`. */
  featurePlanName: "Avandar Impact",
  /** Checks whether recommended plan applies. */
  isRecommendedPlan: true,
  /** Features exposed by `PremiumPlanConfig`. */
  features: [
    "Everything in the basic plan",
    "Add up to 100 data sources, plus 10 data sources per additional team member",
    "Unlimited internal, shareable, and public dashboards",
    "Unlimited data size per dashboard",
    "Unlimited AI usage",
    "Priority support and attention to feature requests",
  ],
} as const satisfies PlanConfig;

/** Free plan limits config available to config callers. */
export const FreePlanLimitsConfig = {
  /** Max seats allowed exposed by `FreePlanLimitsConfig`. */
  maxSeatsAllowed: 2,
  /** Max datasets allowed exposed by `FreePlanLimitsConfig`. */
  maxDatasetsAllowed: 5,
  /** Max dashboards allowed exposed by `FreePlanLimitsConfig`. */
  maxDashboardsAllowed: 5,
  /** Max shareable dashboards allowed exposed by `FreePlanLimitsConfig`. */
  maxShareableDashboardsAllowed: 1,
  /**
   * Address lookups allowed each month on the free plan. Mirrors
   * `util__geocoding_monthly_allowance`, which enforces it.
   */
  maxGeocodingLookupsPerMonth: 500,
} as const;

/** Basic plan limits config available to config callers. */
export const BasicPlanLimitsConfig = {
  /** Max datasets base exposed by `BasicPlanLimitsConfig`. */
  maxDatasetsBase: 10,
  /** Datasets per additional seat exposed by `BasicPlanLimitsConfig`. */
  datasetsPerAdditionalSeat: 5,
  /** Max dashboards allowed exposed by `BasicPlanLimitsConfig`. */
  maxDashboardsAllowed: null, // unlimited
  /** Max shareable dashboards allowed exposed by `BasicPlanLimitsConfig`. */
  maxShareableDashboardsAllowed: null, // unlimited
  /**
   * Address lookups allowed each month on the basic plan. Mirrors
   * `util__geocoding_monthly_allowance`, which enforces it.
   */
  maxGeocodingLookupsPerMonth: 5000,
} as const;

/** Premium plan limits config available to config callers. */
export const PremiumPlanLimitsConfig = {
  /** Max datasets base exposed by `PremiumPlanLimitsConfig`. */
  maxDatasetsBase: 100,
  /** Datasets per additional seat exposed by `PremiumPlanLimitsConfig`. */
  datasetsPerAdditionalSeat: 10,
  /** Max dashboards allowed exposed by `PremiumPlanLimitsConfig`. */
  maxDashboardsAllowed: null, // unlimited
  /** Max shareable dashboards allowed exposed by `PremiumPlanLimitsConfig`. */
  maxShareableDashboardsAllowed: null, // unlimited
  /**
   * Address lookups allowed each month on the premium plan. Mirrors
   * `util__geocoding_monthly_allowance`, which enforces it.
   */
  maxGeocodingLookupsPerMonth: 25000,
} as const;
