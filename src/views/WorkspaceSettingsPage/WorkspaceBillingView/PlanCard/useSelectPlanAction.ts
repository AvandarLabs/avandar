import { getCurrentUrl } from "@avandar/browser-utils";
import { useLingui } from "@lingui/react/macro";
import { modals } from "@mantine/modals";
import { useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { match } from "ts-pattern";
import { SUPPORT_EMAIL } from "$/config/GlobalAppConfig";
import { SubscriptionClient } from "@/clients/SubscriptionClient";
import { UserClient } from "@/clients/UserClient";
import { notifyError, notifySuccess } from "@/utils/notifications/notify";
import { notifyExpiredSession } from "@/utils/notifications/notifyExpiredSession";
import { getPlanChangeQueriesToInvalidate } from "@/views/WorkspaceSettingsPage/WorkspaceBillingView/getPlanChangeQueriesToInvalidate/getPlanChangeQueriesToInvalidate";
import { getBillingActionFromSelectedPlan } from "@/views/WorkspaceSettingsPage/WorkspaceBillingView/PlanCard/getBillingActionFromSelectedPlan";
import { goToPolarCheckout } from "@/views/WorkspaceSettingsPage/WorkspaceBillingView/PlanCard/goToPolarCheckout";
import { useChangePlanModal } from "@/views/WorkspaceSettingsPage/WorkspaceBillingView/PlanCard/openChangePlanModal/useChangePlanModal";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { SubscriptionPlan } from "@/views/WorkspaceSettingsPage/WorkspaceBillingView/SubscriptionPlan.types";

type Options = {
  workspaceId: Workspace.Id;
  workspaceSlug: string;
  currentSubscription: Workspace.WithSubscription["subscription"];
  currentSubscribedPlan: SubscriptionPlan | undefined;
  selectedPlan: SubscriptionPlan;
};

type Result = {
  onSelectPlan: () => Promise<void>;
  isLoading: boolean;
};

type LaunchPolarCheckoutOptions = {
  router: ReturnType<typeof useRouter>;
  workspaceId: Workspace.Id;
  workspaceSlug: string;
  userId: User.Id;
  email: string;
  currentSubscription: Workspace.WithSubscription["subscription"];
  selectedPlan: SubscriptionPlan;
};

async function _launchPolarCheckout(
  params: LaunchPolarCheckoutOptions,
): Promise<void> {
  const { router, workspaceId, workspaceSlug, currentSubscription } = params;
  const { selectedPlan, userId, email } = params;
  const currentURL = getCurrentUrl();
  const successURL = router.buildLocation({
    to: "/$workspaceSlug/checkout",
    params: { workspaceSlug },
    search: { success: true },
  });
  await goToPolarCheckout({
    polarProductId: selectedPlan.polarProductId,
    userId,
    workspaceId,
    returnURL: currentURL,
    successURL: `${window.location.origin}${successURL.href}&checkout_id={CHECKOUT_ID}`,
    checkoutEmail: currentSubscription?.polarCustomerEmail ?? email,
    currentPolarSubscriptionId: currentSubscription?.polarSubscriptionId,
    currentCustomerId: currentSubscription?.polarCustomerId,
    numSeats: selectedPlan.priceType === "seat_based" ? 1 : undefined,
  });
}

type ExecuteBillingActionParams = {
  billingAction: ReturnType<typeof getBillingActionFromSelectedPlan>;
  options: Options;
  userId: User.Id;
  email: string;
  router: ReturnType<typeof useRouter>;
  getUpdateErrorMessage: () => string;
  createFreeSub: (args: { workspaceId: Workspace.Id }) => void;
  setIsLoadingCheckoutPage: (loading: boolean) => void;
  openChangePlanModal: ReturnType<typeof useChangePlanModal>;
};

async function _executeBillingAction(
  params: ExecuteBillingActionParams,
): Promise<void> {
  const { options, billingAction, getUpdateErrorMessage } = params;
  await match(billingAction)
    .with({ type: "billing_error" }, () => {
      notifyError(getUpdateErrorMessage());
    })
    .with({ type: "create_native_free" }, () => {
      params.createFreeSub({ workspaceId: options.workspaceId });
    })
    .with({ type: "polar_checkout" }, async () => {
      params.setIsLoadingCheckoutPage(true);
      await _launchPolarCheckout({
        router: params.router,
        workspaceId: options.workspaceId,
        workspaceSlug: options.workspaceSlug,
        userId: params.userId,
        email: params.email,
        currentSubscription: options.currentSubscription,
        selectedPlan: options.selectedPlan,
      });
    })
    .with({ type: "change_plan" }, () => {
      const subId = options.currentSubscription?.polarSubscriptionId;
      if (options.currentSubscribedPlan && subId) {
        params.openChangePlanModal({
          workspaceId: options.workspaceId,
          newPlan: options.selectedPlan,
          currentPlan: options.currentSubscribedPlan,
          currentSubscriptionId: subId,
        });
      } else {
        notifyError(getUpdateErrorMessage());
      }
    })
    .exhaustive();
}

function useCreateFreeSubMutation(
  getUpdateErrorMessage: () => string,
): ReturnType<typeof SubscriptionClient.useCreateFreeSubscription> {
  const { t } = useLingui();
  return SubscriptionClient.useCreateFreeSubscription({
    onSuccess: () => {
      modals.closeAll();
      notifySuccess(t`You're on the Free plan`);
    },
    onError: () => {
      notifyError(getUpdateErrorMessage());
    },
    queriesToInvalidate: getPlanChangeQueriesToInvalidate(),
  });
}

/** Handles checkout, free-plan activation, and plan changes for PlanCard. */
export function useSelectPlanAction(options: Options): Result {
  const { t } = useLingui();
  const router = useRouter();
  const [userProfile] = UserClient.useGetProfile({
    workspaceId: options.workspaceId,
  });
  const openChangePlanModal = useChangePlanModal();
  const [isLoadingCheckoutPage, setIsLoadingCheckoutPage] = useState(false);
  const getUpdateErrorMessage = (): string => {
    return t`We were unable to update your subscription. Please contact ${SUPPORT_EMAIL}`;
  };
  const [createFreeSub, isCreatingFreeSub] = useCreateFreeSubMutation(
    getUpdateErrorMessage,
  );

  const onSelectPlan = async (): Promise<void> => {
    if (!userProfile) {
      notifyExpiredSession();
      return;
    }
    const billingAction = getBillingActionFromSelectedPlan(options);
    await _executeBillingAction({
      billingAction,
      options,
      userId: userProfile.userId,
      email: userProfile.email,
      router,
      getUpdateErrorMessage,
      createFreeSub,
      setIsLoadingCheckoutPage,
      openChangePlanModal,
    });
  };

  return {
    onSelectPlan,
    isLoading: isLoadingCheckoutPage || isCreatingFreeSub,
  };
}
