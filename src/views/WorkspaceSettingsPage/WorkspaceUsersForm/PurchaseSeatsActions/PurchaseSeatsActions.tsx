import { Trans, useLingui } from "@lingui/react/macro";
import { Button, Divider, Group, Text } from "@mantine/core";
import { modals } from "@mantine/modals";
import { goToBillingPortal } from "@/views/WorkspaceSettingsPage/WorkspaceBillingView/BillingPortalButton/goToBillingPortal";
import css from "./PurchaseSeatsActions.module.css";
import type { UserId } from "$/models/User/User.types";
import type { ReactNode } from "react";

type Props = {
  seatsToAdd: number;
  isPurchasing: boolean;
  userId: UserId;
  onPurchase: () => void;
};

/** Footer actions and billing-portal link for the purchase-seats modal. */
export function PurchaseSeatsActions({
  seatsToAdd,
  isPurchasing,
  userId,
  onPurchase,
}: Props): ReactNode {
  const { t } = useLingui();
  return (
    <>
      <Group justify="flex-end">
        <Button
          variant="default"
          onClick={() => {
            modals.closeAll();
          }}
        >
          <Trans>Cancel</Trans>
        </Button>
        <Button loading={isPurchasing} onClick={onPurchase}>
          {seatsToAdd === 1 ? (
            <Trans>Purchase {seatsToAdd} seat</Trans>
          ) : (
            <Trans>Purchase {seatsToAdd} seats</Trans>
          )}
        </Button>
      </Group>

      <Divider label={t`or`} labelPosition="center" />

      <Text
        size="sm"
        c="blue"
        className={css.billingPortalLink}
        onClick={() => {
          modals.closeAll();
          goToBillingPortal({ userId });
        }}
      >
        <Trans>Manage seats in billing portal →</Trans>
      </Text>
    </>
  );
}
