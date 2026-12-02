import { useMutation } from "@avandar/query-hooks";
import { useLingui } from "@lingui/react/macro";
import { Text } from "@mantine/core";
import { modals } from "@mantine/modals";
import { match } from "ts-pattern";
import { SUPPORT_EMAIL } from "$/config/GlobalAppConfig";
import { APIClient } from "@/clients/APIClient";
import { SubscriptionClient } from "@/clients/SubscriptionClient";
import { useCurrentUser } from "@/hooks/users/useCurrentUser";
import { Logger } from "@/utils/Logger";
import { notifyError, notifySuccess } from "@/utils/notifications/notify";
import { goToBillingPortal } from "@/views/WorkspaceSettingsPage/WorkspaceBillingView/BillingPortalButton/goToBillingPortal";
import { getPlanChangeQueriesToInvalidate } from "@/views/WorkspaceSettingsPage/WorkspaceBillingView/getPlanChangeQueriesToInvalidate/getPlanChangeQueriesToInvalidate";
import { ChangePlanModalContents } from "@/views/WorkspaceSettingsPage/WorkspaceBillingView/PlanCard/openChangePlanModal/ChangePlanModalContents";
import type { FeaturePlanType } from "$/models/Subscription/Subscription.types";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { SubscriptionPlan } from "@/views/WorkspaceSettingsPage/WorkspaceBillingView/SubscriptionPlan.types";
import type { UseMutationResultTuple } from "@avandar/query-hooks";

function _featurePlanTypeToLevel(featurePlanType: FeaturePlanType): number {
  return match(featurePlanType)
    .with("free", () => {
      return 0;
    })
    .with("basic", () => {
      return 1;
    })
    .with("premium", () => {
      return 2;
    })
    .exhaustive();
}

type OpenChangePlanModalOptions = {
  workspaceId: Workspace.Id;
  newPlan: SubscriptionPlan;
  currentSubscriptionId: string;
  currentPlan: SubscriptionPlan;
};

type UpdateSubscriptionVariables = {
  newPlan: SubscriptionPlan;
  currentSubscriptionId: string;
};

type UpdateSubscriptionFn = UseMutationResultTuple<
  void,
  UpdateSubscriptionVariables
>[0];

type ChangePlanMutations = {
  sendUpdateSubscriptionRequest: UpdateSubscriptionFn;
  convertToNativeFree: ReturnType<
    typeof SubscriptionClient.useCreateFreeSubscription
  >[0];
  isConvertingToNativeFree: boolean;
};

type ChangePlanModalLabels = {
  titleText: string;
  confirmLabel: string;
  cancelLabel: string;
};

function useUpdateSubscriptionMutation(
  getUpdateErrorMessage: () => string,
): UpdateSubscriptionFn {
  const { t } = useLingui();
  const [sendUpdateSubscriptionRequest] = useMutation({
    mutationFn: async ({
      newPlan,
      currentSubscriptionId,
    }: UpdateSubscriptionVariables) => {
      await APIClient.patch({
        route: "subscriptions/:subscriptionId/product",
        pathParams: { subscriptionId: currentSubscriptionId },
        body: { newPolarProductId: newPlan.polarProductId },
      });
    },
    onSuccess: () => {
      notifySuccess(t`Subscription updated successfully`);
      modals.closeAll();
    },
    onError: (error) => {
      Logger.error("There was an error updating the subscription", {
        errorMessage: error.message,
      });
      notifyError(getUpdateErrorMessage());
    },
    queriesToInvalidate: getPlanChangeQueriesToInvalidate(),
  });
  return sendUpdateSubscriptionRequest;
}

function useChangePlanMutations(): ChangePlanMutations {
  const { t } = useLingui();
  const getUpdateErrorMessage = (): string => {
    return t`We were unable to update your subscription. Please contact ${SUPPORT_EMAIL}`;
  };
  const sendUpdateSubscriptionRequest = useUpdateSubscriptionMutation(
    getUpdateErrorMessage,
  );
  const [convertToNativeFree, isConvertingToNativeFree] =
    SubscriptionClient.useCreateFreeSubscription({
      onSuccess: () => {
        notifySuccess(t`You're on the Free plan`);
        modals.closeAll();
      },
      onError: (error) => {
        Logger.error("There was an error converting to native free", {
          errorMessage: error.message,
        });
        notifyError(getUpdateErrorMessage());
      },
      queriesToInvalidate: getPlanChangeQueriesToInvalidate(),
    });
  return {
    sendUpdateSubscriptionRequest,
    convertToNativeFree,
    isConvertingToNativeFree,
  };
}

function useChangePlanModalLabels(): (
  newPlan: SubscriptionPlan,
  currentPlan: SubscriptionPlan,
) => ChangePlanModalLabels {
  const { t } = useLingui();
  return (newPlan: SubscriptionPlan, currentPlan: SubscriptionPlan) => {
    const isUpgradingPlan =
      _featurePlanTypeToLevel(newPlan.featurePlan.type) >
      _featurePlanTypeToLevel(currentPlan.featurePlan.type);
    const newPlanName = newPlan.featurePlan.metadata.featurePlanName;
    const newPlanSubType =
      newPlan.priceType === "seat_based"
        ? newPlan.planInterval === "month"
          ? t`Monthly`
          : t`Annual`
        : newPlan.priceType === "custom"
          ? t`Pay What You Want`
          : t`Free`;
    const titleText = isUpgradingPlan
      ? t`Upgrading plan to ${newPlanName} (${newPlanSubType})`
      : t`Changing plan to ${newPlanName} (${newPlanSubType})`;
    const confirmLabel =
      newPlan.priceType === "custom"
        ? t`Go to billing portal`
        : newPlan.priceType === "free"
          ? t`Switch to Free plan`
          : t`Update subscription`;
    return { titleText, confirmLabel, cancelLabel: t`Cancel` };
  };
}

/**
 * @returns A function that opens the change plan modal.
 */
export function useChangePlanModal(): (
  options: OpenChangePlanModalOptions,
) => void {
  const user = useCurrentUser();
  const buildLabels = useChangePlanModalLabels();
  const mutations = useChangePlanMutations();

  return (options: OpenChangePlanModalOptions) => {
    const { workspaceId, newPlan, currentPlan, currentSubscriptionId } =
      options;
    const { titleText, confirmLabel, cancelLabel } = buildLabels(
      newPlan,
      currentPlan,
    );
    const modalId = modals.openConfirmModal({
      title: (
        <Text size="xl" fw={600} span>
          {titleText}
        </Text>
      ),
      labels: { confirm: confirmLabel, cancel: cancelLabel },
      closeOnConfirm: false,
      size: "xxl",
      children: <ChangePlanModalContents newPlan={newPlan} />,
      onConfirm: () => {
        if (newPlan.priceType === "custom" && user) {
          goToBillingPortal({ userId: user.id });
        } else if (newPlan.priceType === "free") {
          mutations.convertToNativeFree({ workspaceId });
        } else {
          mutations.sendUpdateSubscriptionRequest({
            newPlan,
            currentSubscriptionId,
          });
        }
        modals.updateModal({
          modalId,
          confirmProps: { loading: true, disabled: true },
        });
      },
      confirmProps: { loading: mutations.isConvertingToNativeFree },
    });
  };
}
