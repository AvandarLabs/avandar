import { Trans, useLingui } from "@lingui/react/macro";
import { Stack, Text } from "@mantine/core";
import { modals } from "@mantine/modals";
import { WorkspaceBillingView } from "@/views/WorkspaceSettingsPage/WorkspaceBillingView/WorkspaceBillingView";
import { PurchaseSeatsModalContents } from "@/views/WorkspaceSettingsPage/WorkspaceUsersForm/PurchaseSeatsModalContents";
import type { SubscriptionRead } from "$/models/Subscription/Subscription.types";
import type { UserId } from "$/models/User/User.types";

type OpenSeatLimitModalParams = {
  featurePlanType: string | undefined;
  subscription: SubscriptionRead;
  numberOfSeats: number;
  userId: UserId;
  onSeatsAdded: () => void;
};

/** Returns a callback that opens the free-tier upgrade or add-seats modal. */
export function useOpenSeatLimitModal(): (
  params: OpenSeatLimitModalParams,
) => void {
  const { t } = useLingui();

  return ({
    featurePlanType,
    subscription,
    numberOfSeats,
    userId,
    onSeatsAdded,
  }: OpenSeatLimitModalParams): void => {
    if (featurePlanType === "free") {
      modals.open({
        title: t`Seat limit reached`,
        size: "100%",
        styles: { content: { height: "100%" } },
        children: (
          <Stack>
            <Text>
              <Trans>
                Your workspace is on the Free plan, which supports up to 2
                seats. To invite more team members, upgrade to a paid plan for
                unlimited seats.
              </Trans>
            </Text>
            <WorkspaceBillingView hideTitle hideIntroText />
          </Stack>
        ),
      });
      return;
    }

    modals.open({
      title: t`Additional seats required`,
      children: (
        <PurchaseSeatsModalContents
          subscription={subscription}
          currentSeatUsage={numberOfSeats}
          userId={userId}
          onSeatsAdded={onSeatsAdded}
        />
      ),
    });
  };
}
