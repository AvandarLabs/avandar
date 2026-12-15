import { registry } from "@avandar/utils";
import {
  BasicPlanLimitsConfig,
  FreePlanLimitsConfig,
  PremiumPlanLimitsConfig,
} from "$/config/FeaturePlansConfig.ts";
import { canAddDatasets } from "$/models/Subscription/SubscriptionModule/subscriptionEntitlements/canAddDatasets.ts";
import { canInviteMembers } from "$/models/Subscription/SubscriptionModule/subscriptionEntitlements/canInviteMembers.ts";
import { canPublishShareableDashboard } from "$/models/Subscription/SubscriptionModule/subscriptionEntitlements/canPublishShareableDashboard.ts";
import { doesSubscriptionGrantEntitlements } from "$/models/Subscription/SubscriptionModule/subscriptionEntitlements/doesSubscriptionGrantEntitlements.ts";
import { getEffectiveEntitlementLimits } from "$/models/Subscription/SubscriptionModule/subscriptionEntitlements/getEffectiveEntitlementLimits.ts";
import type {
  FeaturePlanType,
  PolarCustomerId,
  PolarProductId,
  ResolvedFeaturePlanType,
  SubscriptionId,
  SubscriptionPermission,
  SubscriptionPolarId,
  SubscriptionRead,
  SubscriptionStatus,
} from "$/models/Subscription/Subscription.types.ts";
import type { UserId } from "$/models/User/User.types.ts";
import type { Tables, TablesInsert } from "$/types/database.types.ts";

type ComputeSubscriptionLimitsForDBResult = {
  max_seats_allowed: number;
  max_datasets_allowed: number | null;
  max_dashboards_allowed: number | null;
  max_shareable_dashboards_allowed: number | null;
};

/** Shared subscription module configuration. */
export const SubscriptionModule = {
  /** Feature plan types exposed by `SubscriptionModule`. */
  FeaturePlanTypes: registry<FeaturePlanType>().keys(
    "free",
    "basic",
    "premium",
  ),
  /** Statuses exposed by `SubscriptionModule`. */
  Statuses: registry<SubscriptionStatus>().keys(
    "incomplete",
    "incomplete_expired",
    "trialing",
    "active",
    "past_due",
    "canceled",
    "unpaid",
  ),
  /** Permissions exposed by `SubscriptionModule`. */
  Permissions: registry<SubscriptionPermission>().keys(
    "can_add_datasets",
    "can_invite_users",
    "can_publish_shareable_dashboard",
  ),

  /**
   * Whether the caller may receive a subscription permission result.
   * Unknown subscriptions and non-members always get false (no probing).
   */
  canQuerySubscriptionPermission: (options: {
    subscriptionFound: boolean;
    isWorkspaceMember: boolean;
  }): boolean => {
    if (!options.subscriptionFound || !options.isWorkspaceMember) {
      return false;
    }
    return true;
  },

  /**
   * The entitlement questions: which caps apply to this subscription, and
   * whether the workspace is still under each of them. Documented on the
   * functions themselves in `subscriptionEntitlements/`.
   */
  doesSubscriptionGrantEntitlements,
  /** Returns effective entitlement limits. */
  getEffectiveEntitlementLimits,
  /** Checks whether add datasets applies. */
  canAddDatasets,
  /** Checks whether publish shareable dashboard applies. */
  canPublishShareableDashboard,
  /** Checks whether invite members applies. */
  canInviteMembers,

  /**
   * Whether the workspace still needs billing onboarding (no row or inactive).
   */
  needsBillingSetup: (subscription: SubscriptionRead | undefined): boolean => {
    return !doesSubscriptionGrantEntitlements(subscription);
  },

  /**
   * Whether to prompt the user to upgrade because the workspace cannot add
   * another dataset. A workspace that still needs billing setup already gets
   * the blocking plan-selection prompt, so this only applies to a workspace
   * whose active plan is at its dataset cap.
   */
  shouldPromptForDatasetLimitUpgrade: (
    options: Readonly<{
      subscription: SubscriptionRead | undefined;
      isAddAllowed: boolean;
    }>,
  ): boolean => {
    return (
      !options.isAddAllowed &&
      !SubscriptionModule.needsBillingSetup(options.subscription)
    );
  },

  /**
   * Resolves the workspace's effective feature plan. Returns
   * `no_subscription` when the row is missing (UI should redirect), and
   * collapses inactive/canceled paid rows to `free` so feature gates stay
   * conservative when entitlements lapse.
   */
  resolveFeaturePlanTypeForWorkspace: (options: {
    subscription: SubscriptionRead | undefined;
  }): ResolvedFeaturePlanType => {
    const { subscription } = options;
    if (subscription === undefined) {
      return { type: "no_subscription" };
    }
    if (!doesSubscriptionGrantEntitlements(subscription)) {
      return { type: "plan", featurePlanType: "free" };
    }
    return { type: "plan", featurePlanType: subscription.featurePlanType };
  },

  /** Whether a subscription row is a native free subscription (no Polar). */
  isNativeFreeSubscription: (
    subscription: Pick<
      SubscriptionRead,
      "polarSubscriptionId" | "featurePlanType"
    >,
  ): boolean => {
    return (
      subscription.polarSubscriptionId === undefined &&
      subscription.featurePlanType === "free"
    );
  },

  /** Whether create-free should run for this workspace subscription state. */
  shouldCreateNativeFreeSubscription: (
    subscription:
      | Pick<
          SubscriptionRead,
          "polarSubscriptionId" | "featurePlanType" | "subscriptionStatus"
        >
      | undefined,
  ): boolean => {
    return (
      subscription === undefined ||
      subscription.subscriptionStatus === "canceled"
    );
  },

  /**
   * Whether Polar checkout/sync may merge onto an existing subscription row.
   */
  canPolarCheckoutMergeOntoExistingRow: (
    row: Pick<
      Tables<"subscriptions">,
      "polar_subscription_id" | "subscription_status"
    >,
  ): boolean => {
    return (
      row.polar_subscription_id === null ||
      row.subscription_status === "canceled"
    );
  },

  /**
   * DB fields for insert/update when creating a native free subscription.
   *
   * Lives on `SubscriptionModule` (not `SubscriptionParsers`) because this
   * function is called from Supabase edge functions running on Deno, and
   * `SubscriptionParsers` still imports from src/ paths that are not
   * Deno-compatible. Keep this Deno-safe: depend only on
   * `FeaturePlansConfig`, `database.types`, and pure helpers.
   */
  buildNativeFreeFieldsForDB: (options: {
    workspaceId: SubscriptionRead["workspaceId"];
    subscriptionOwnerId: UserId;
    startedAt?: string;
  }): Omit<
    TablesInsert<"subscriptions">,
    "id" | "created_at" | "updated_at"
  > => {
    const startedAt = options.startedAt ?? new Date().toISOString();

    return {
      workspace_id: options.workspaceId,
      subscription_owner_id: options.subscriptionOwnerId,
      feature_plan_type: "free",
      subscription_status: "active",
      started_at: startedAt,
      current_period_start: startedAt,
      current_period_end: null,
      ends_at: null,
      ended_at: null,
      polar_subscription_id: null,
      polar_customer_id: null,
      polar_customer_email: null,
      polar_product_id: null,
      ...SubscriptionModule.computeSubscriptionLimitsForDB({
        featurePlan: "free",
        numSeats: 1,
      }),
    };
  },

  /**
   * Returns used, max, and remaining seat counts for billing UI. Returns
   * `undefined` for `maxSeats` / `remainingSeats` when no subscription row
   * exists yet.
   */
  getSeatInfo: ({
    subscription,
    numMembersInWorkspace,
  }: {
    subscription: SubscriptionRead | undefined;
    numMembersInWorkspace: number;
  }): {
    usedSeats: number;
    maxSeats: number | undefined;
    remainingSeats: number | undefined;
  } => {
    const maxSeats = subscription?.maxSeatsAllowed;
    const remainingSeats =
      maxSeats != null ? maxSeats - numMembersInWorkspace : undefined;
    return {
      usedSeats: numMembersInWorkspace,
      maxSeats,
      remainingSeats,
    };
  },

  /**
   * Computes the four subscription limit columns to store in the
   * `subscriptions` table. Returns DB-column-name keys so the result can be
   * spread directly into a Supabase insert/update/upsert object.
   *
   * @param options.featurePlan - "free" | "basic" | "premium"
   * @param options.numSeats - Number of purchased seats (>= 1)
   */
  computeSubscriptionLimitsForDB: ({
    featurePlan,
    numSeats,
  }: {
    featurePlan: FeaturePlanType;
    numSeats: number;
  }): ComputeSubscriptionLimitsForDBResult => {
    if (featurePlan === "free") {
      return {
        max_seats_allowed: FreePlanLimitsConfig.maxSeatsAllowed,
        max_datasets_allowed: FreePlanLimitsConfig.maxDatasetsAllowed,
        max_dashboards_allowed: FreePlanLimitsConfig.maxDashboardsAllowed,
        max_shareable_dashboards_allowed:
          FreePlanLimitsConfig.maxShareableDashboardsAllowed,
      };
    }

    const limitsConfig =
      featurePlan === "basic" ? BasicPlanLimitsConfig : PremiumPlanLimitsConfig;
    const additionalSeats = numSeats - 1;

    return {
      max_seats_allowed: numSeats,
      max_datasets_allowed:
        limitsConfig.maxDatasetsBase +
        additionalSeats * limitsConfig.datasetsPerAdditionalSeat,
      max_dashboards_allowed: limitsConfig.maxDashboardsAllowed,
      max_shareable_dashboards_allowed:
        limitsConfig.maxShareableDashboardsAllowed,
    };
  },

  /**
   * Maps a `subscriptions` DB row to a SubscriptionRead model (edge-safe).
   * Right now, SubscriptionParsers still imports functions from src/ which is
   * not deno-compatible. Once SubscriptionParsers only imports filed from
   * deno-compatible paths, we can stop using this function in Supabase
   * edge functions and instead just call the SubscriptionParsers directly.
   */
  fromDbRowToRead: (row: Tables<"subscriptions">): SubscriptionRead => {
    return {
      id: row.id as SubscriptionId,
      workspaceId: row.workspace_id as SubscriptionRead["workspaceId"],
      subscriptionOwnerId: row.subscription_owner_id as UserId,
      createdAt: new Date(row.created_at),
      updatedAt: new Date(row.updated_at),
      polarSubscriptionId:
        row.polar_subscription_id != null
          ? (row.polar_subscription_id as SubscriptionPolarId)
          : undefined,
      polarProductId:
        row.polar_product_id != null
          ? (row.polar_product_id as PolarProductId)
          : undefined,
      polarCustomerEmail: row.polar_customer_email ?? undefined,
      polarCustomerId:
        row.polar_customer_id != null
          ? (row.polar_customer_id as PolarCustomerId)
          : undefined,
      featurePlanType: row.feature_plan_type,
      subscriptionStatus: row.subscription_status,
      maxSeatsAllowed: row.max_seats_allowed,
      maxDatasetsAllowed: row.max_datasets_allowed ?? undefined,
      maxDashboardsAllowed: row.max_dashboards_allowed ?? undefined,
      maxShareableDashboardsAllowed:
        row.max_shareable_dashboards_allowed ?? undefined,
      startedAt: row.started_at != null ? new Date(row.started_at) : undefined,
      endsAt: row.ends_at != null ? new Date(row.ends_at) : undefined,
      endedAt: row.ended_at != null ? new Date(row.ended_at) : undefined,
      currentPeriodStart:
        row.current_period_start != null
          ? new Date(row.current_period_start)
          : undefined,
      currentPeriodEnd:
        row.current_period_end != null
          ? new Date(row.current_period_end)
          : undefined,
    };
  },
};
