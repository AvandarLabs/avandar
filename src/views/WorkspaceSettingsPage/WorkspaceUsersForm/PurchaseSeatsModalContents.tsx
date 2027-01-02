import { useMutation } from "@avandar/query-hooks";
import { Trans, useLingui } from "@lingui/react/macro";
import { NumberInput, Stack, Text } from "@mantine/core";
import { modals } from "@mantine/modals";
import { useState } from "react";
import { APIClient } from "@/clients/APIClient";
import { WorkspaceClient } from "@/clients/WorkspaceClient";
import { notifySuccess } from "@/utils/notifications/notify";
import { PurchaseSeatsActions } from "./PurchaseSeatsActions/PurchaseSeatsActions";
import type { SubscriptionRead } from "$/models/Subscription/Subscription.types";
import type { UserId } from "$/models/User/User.types";
import type { UseMutationResultTuple } from "@avandar/query-hooks";

type Props = {
  subscription: SubscriptionRead;
  currentSeatUsage: number;
  userId: UserId;
  onSeatsAdded: () => void;
};

function usePurchaseSeatsMutation({
  subscription,
  onSeatsAdded,
}: {
  subscription: SubscriptionRead;
  onSeatsAdded: () => void;
}): UseMutationResultTuple<unknown, { seatsToAdd: number }> {
  const { t } = useLingui();
  return useMutation({
    mutationFn: (variables: { seatsToAdd: number }) => {
      if (subscription.polarSubscriptionId === undefined) {
        throw new Error("Seat purchases require a Polar-backed subscription.");
      }
      return APIClient.patch({
        route: "subscriptions/:subscriptionId/seats",
        pathParams: { subscriptionId: subscription.polarSubscriptionId },
        body: { seatsToAdd: variables.seatsToAdd },
      });
    },
    onSuccess: () => {
      notifySuccess({ title: t`Seats purchased successfully` });
      modals.closeAll();
      onSeatsAdded();
    },
    queryToInvalidate: WorkspaceClient.QueryKeys.getWorkspacesOfCurrentUser(),
  });
}

/**
 * Modal body that lets a workspace owner buy additional seats on a Polar
 * subscription, or open the Polar billing portal to manage seats there.
 */
export function PurchaseSeatsModalContents(props: Props): JSX.Element {
  const { currentSeatUsage } = props;
  const { t } = useLingui();
  const [seatsToAdd, setSeatsToAdd] = useState(1);
  const [purchaseSeats, isPurchasing] = usePurchaseSeatsMutation({
    subscription: props.subscription,
    onSeatsAdded: props.onSeatsAdded,
  });
  const totalSeats = props.subscription.maxSeatsAllowed;

  return (
    <Stack>
      <Text size="sm">
        {totalSeats === 1 ? (
          <Trans>
            Your workspace has used all {currentSeatUsage} of its {totalSeats}{" "}
            seat.
          </Trans>
        ) : (
          <Trans>
            Your workspace has used all {currentSeatUsage} of its {totalSeats}{" "}
            seats.
          </Trans>
        )}
      </Text>
      <NumberInput
        label={t`Number of seats to add`}
        min={1}
        value={seatsToAdd}
        onChange={(value) => {
          setSeatsToAdd(Number(value) || 1);
        }}
      />
      <PurchaseSeatsActions
        seatsToAdd={seatsToAdd}
        isPurchasing={isPurchasing}
        userId={props.userId}
        onPurchase={() => {
          purchaseSeats({ seatsToAdd });
        }}
      />
    </Stack>
  );
}
