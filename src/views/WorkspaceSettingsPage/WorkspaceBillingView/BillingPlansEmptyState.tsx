import { Trans } from "@lingui/react/macro";
import { Loader, Stack, Text } from "@mantine/core";
import { BillingViewHeader } from "@/views/WorkspaceSettingsPage/WorkspaceBillingView/BillingViewHeader";
import type { ReactNode } from "react";

type Props = {
  hideTitle?: boolean;
  hideIntroText?: boolean;
  isLoading: boolean;
};

/** Loading or empty-plans placeholder for WorkspaceBillingViewContent. */
export function BillingPlansEmptyState({
  hideTitle,
  hideIntroText,
  isLoading,
}: Props): ReactNode {
  return (
    <Stack gap="lg">
      <BillingViewHeader hideTitle={hideTitle} hideIntroText={hideIntroText} />
      {isLoading ? (
        <Stack>
          <Text>
            <Trans>Loading plans...</Trans>
          </Text>
          <Loader />
        </Stack>
      ) : (
        <Text>
          <Trans>No plans available.</Trans>
        </Text>
      )}
    </Stack>
  );
}
