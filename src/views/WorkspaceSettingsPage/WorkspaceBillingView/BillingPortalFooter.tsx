import { Trans } from "@lingui/react/macro";
import { Group, Text, Title } from "@mantine/core";
import { BillingPortalButton } from "@/views/WorkspaceSettingsPage/WorkspaceBillingView/BillingPortalButton/BillingPortalButton";
import type { ReactNode } from "react";

/** Subscription management and payment-method links to the billing portal. */
export function BillingPortalFooter(): ReactNode {
  return (
    <>
      <Group gap="xxxs" align="center">
        <Text c="dimmed">
          <Trans>
            For more control over your subscription, you can manage your
            subscription in your
          </Trans>
        </Text>
        <BillingPortalButton>
          <Trans>billing portal.</Trans>
        </BillingPortalButton>
      </Group>
      <div>
        <Title order={3} mb="xs">
          <Trans>Payment Methods</Trans>
        </Title>
        <Group gap="xxxs" align="center">
          <Text c="dimmed">
            <Trans>Changes to your payment method can be made in your</Trans>
          </Text>
          <BillingPortalButton>
            <Trans>billing portal.</Trans>
          </BillingPortalButton>
        </Group>
      </div>
    </>
  );
}
