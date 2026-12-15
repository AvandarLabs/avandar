import { useLingui } from "@lingui/react/macro";
import { match } from "ts-pattern";
import {
  BasicPlanConfig,
  FreePlanConfig,
  PremiumPlanConfig,
} from "$/config/FeaturePlansConfig";
import { isOneOf } from "@/lib/utils/guards/guards";
import { Logger } from "@/utils/Logger";
import type {
  AnnualPaidSeatsPlan,
  FeaturePlan,
  FreePlanVariants,
  MonthlyPaidSeatsPlan,
  MonthlyPayWhatYouWantPlan,
  PaidPlanVariants,
  SubscriptionPlan,
} from "@/views/WorkspaceSettingsPage/WorkspaceBillingView/SubscriptionPlan.types";
import type { SegmentedControlItem } from "@mantine/core";
import type { SubscriptionsAPI } from "@sbfn/subscriptions/SubscriptionsRoutes.types";

type AvaPolarProduct =
  SubscriptionsAPI["subscriptions"]["/products"]["GET"]["returnType"]["products"][number];

const FREE_CHOICE_VALUES = ["custom", "free"] as const;
const PAID_CHOICE_VALUES = ["year", "month"] as const;

/** Localized free-plan variant choices for the segmented control. */
export function useFreeChoices(): readonly SegmentedControlItem[] {
  const { t } = useLingui();
  return [
    { value: "custom", label: t`Pay what you want` },
    { value: "free", label: t`Free` },
  ];
}

/** Localized paid-plan variant choices for the segmented control. */
export function usePaidChoices(): readonly SegmentedControlItem[] {
  const { t } = useLingui();
  return [
    { value: "year", label: t`Pay yearly` },
    { value: "month", label: t`Pay monthly` },
  ];
}

/** Checks whether valid free plan variant applies. */
export function isValidFreePlanVariant(
  choice: string,
): choice is FreePlanVariants {
  return isOneOf(choice, FREE_CHOICE_VALUES);
}

/** Checks whether valid paid plan variant applies. */
export function isValidPaidPlanVariant(
  choice: string,
): choice is PaidPlanVariants {
  return isOneOf(choice, PAID_CHOICE_VALUES);
}

/**
 * Extracts the base name from a product name by removing parentheses and their
 * contents.
 * Example: "Avandar Sandbox Basic (Monthly)" -> "Avandar Sandbox Basic"
 */
export function getBasePlanName(fullPlanName: string | undefined): string {
  if (fullPlanName === undefined) {
    return "Unknown Plan";
  }
  return fullPlanName.replace(/\s*\([^)]*\)\s*$/, "").trim();
}

/**
 * Narrows a subscription plan to a free plan, for example when selecting
 * the free option from a group of plans. Returns false for undefined.
 */
export function isFreePlan(
  plan: SubscriptionPlan | undefined,
): plan is SubscriptionPlan & { priceType: "free" } {
  return plan?.priceType === "free";
}

/** Checks whether seat based plan applies. */
export function isSeatBasedPlan(
  plan: SubscriptionPlan | undefined,
): plan is SubscriptionPlan & { priceType: "seat_based" } {
  return plan?.priceType === "seat_based";
}

/**
 * Narrows a subscription plan to a monthly paid-seat plan, for example when
 * selecting a monthly option from a plan group. Returns false for undefined.
 */
export function isMonthlyPaidSeatsPlan(
  plan: SubscriptionPlan | undefined,
): plan is MonthlyPaidSeatsPlan {
  return plan?.priceType === "seat_based" && plan?.planInterval === "month";
}

/**
 * Narrows a subscription plan to an annual paid-seat plan, for example when
 * selecting an annual option from a plan group. Returns false for undefined.
 */
export function isAnnualPaidSeatsPlan(
  plan: SubscriptionPlan | undefined,
): plan is AnnualPaidSeatsPlan {
  return plan?.priceType === "seat_based" && plan?.planInterval === "year";
}

/** Checks whether pay what you want plan applies. */
export function isPayWhatYouWantPlan(
  plan: SubscriptionPlan | undefined,
): plan is SubscriptionPlan & { priceType: "custom" } {
  return plan?.priceType === "custom";
}

/** Checks whether monthly pay what you want plan applies. */
export function isMonthlyPayWhatYouWantPlan(
  plan: SubscriptionPlan | undefined,
): plan is MonthlyPayWhatYouWantPlan {
  return plan?.priceType === "custom" && plan?.planInterval === "month";
}

function _getFeaturePlanType(
  product: AvaPolarProduct,
): FeaturePlan | undefined {
  const { metadata } = product;
  if ("featurePlanType" in metadata) {
    if (metadata.featurePlanType === "free") {
      return {
        type: "free" as const,
        metadata: FreePlanConfig,
      };
    }
    if (metadata.featurePlanType === "basic") {
      return {
        type: "basic" as const,
        metadata: BasicPlanConfig,
      };
    }
    if (metadata.featurePlanType === "premium") {
      return {
        type: "premium" as const,
        metadata: PremiumPlanConfig,
      };
    }
  }
  Logger.error("Polar Product metadata is missing a `featurePlanType`");
  return undefined;
}

type PolarPlanMeta = {
  planBaseName: string;
  metadata: AvaPolarProduct["metadata"];
};

type SeatBasedPlanResult = Extract<
  SubscriptionPlan,
  { priceType: "seat_based" }
> &
  PolarPlanMeta;

type CustomPlanResult = Extract<SubscriptionPlan, { priceType: "custom" }> &
  PolarPlanMeta;

type MakeSeatBasedPlanOptions = {
  product: AvaPolarProduct;
  basePlanName: string;
  featurePlan: FeaturePlan;
  price: Extract<
    AvaPolarProduct["prices"][number],
    { amountType: "seat_based" }
  >;
};

function _makeSeatBasedPlan(
  params: MakeSeatBasedPlanOptions,
): SeatBasedPlanResult | undefined {
  const { product, basePlanName, featurePlan, price } = params;
  const firstTier = price.seatTiers[0];
  const { recurringInterval } = product;
  if (
    !firstTier ||
    (recurringInterval !== "month" && recurringInterval !== "year")
  ) {
    return undefined;
  }
  const { pricePerSeat } = firstTier;
  return {
    priceType: "seat_based" as const,
    polarProductId: product.id,
    isArchived: product.isArchived,
    description: product.description ?? "",
    planFullName: product.name,
    planBaseName: basePlanName,
    metadata: product.metadata,
    pricePerSeat,
    normalizedPricePerSeatPerMonth:
      pricePerSeat / 100 / (recurringInterval === "year" ? 12 : 1),
    priceCurrency: price.priceCurrency,
    planInterval: recurringInterval,
    featurePlan,
  };
}

function _makeCustomPlan(params: {
  product: AvaPolarProduct;
  basePlanName: string;
  featurePlan: FeaturePlan;
}): CustomPlanResult | undefined {
  const { product, basePlanName, featurePlan } = params;
  const { recurringInterval } = product;
  if (recurringInterval !== "month" && recurringInterval !== "year") {
    return undefined;
  }
  return {
    priceType: "custom" as const,
    polarProductId: product.id,
    isArchived: product.isArchived,
    description: product.description ?? "",
    planFullName: product.name,
    planBaseName: basePlanName,
    planInterval: recurringInterval,
    metadata: product.metadata,
    featurePlan,
  };
}

/**
 * Converts a Polar product to a SubscriptionPlan.
 * @param product - The Polar product to convert.
 * @returns The SubscriptionPlan, or undefined if the product is not a valid
 * subscription plan (e.g. if it has no prices).
 */
export function makeSubscriptionPlanFromPolarProduct(
  product: AvaPolarProduct,
): SubscriptionPlan | undefined {
  const basePlanName = getBasePlanName(product.name);
  const featurePlan = _getFeaturePlanType(product);
  if (!featurePlan) {
    return undefined;
  }

  // Free plans are native (no Polar checkout) so we don't need a Polar
  // price to render the Free card.
  if (featurePlan.type === "free") {
    return {
      priceType: "free" as const,
      polarProductId: product.id,
      isArchived: product.isArchived,
      description: product.description ?? "",
      planFullName: product.name,
      featurePlan,
    };
  }

  const firstPrice = product.prices[0];
  if (!firstPrice) {
    return undefined;
  }

  return match(firstPrice)
    .with({ amountType: "free" }, () => {
      return {
        priceType: "free" as const,
        polarProductId: product.id,
        isArchived: product.isArchived,
        description: product.description ?? "",
        planFullName: product.name,
        planBaseName: basePlanName,
        featurePlan,
      };
    })
    .with({ amountType: "custom" }, () => {
      return _makeCustomPlan({ product, basePlanName, featurePlan });
    })
    .with({ amountType: "seat_based" }, (price) => {
      return _makeSeatBasedPlan({ product, basePlanName, featurePlan, price });
    })
    .exhaustive();
}

/** Calculate yearly discount available to workspace billing view callers. */
export function calculateYearlyDiscount(options: {
  monthlyPlanPrice?: number;
  annualPlanPricePerMonth?: number;
}): number | undefined {
  const { monthlyPlanPrice, annualPlanPricePerMonth } = options;
  if (!monthlyPlanPrice || !annualPlanPricePerMonth || monthlyPlanPrice === 0) {
    return undefined;
  }
  const discount =
    ((monthlyPlanPrice - annualPlanPricePerMonth) / monthlyPlanPrice) * 100;
  return Math.round(discount);
}
