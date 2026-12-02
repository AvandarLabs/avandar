import { Trans } from "@lingui/react/macro";
import { Text } from "@mantine/core";
import type { Subscription } from "$/models/Subscription/Subscription";
import type { ReactNode } from "react";

type Props = {
  subscription: Subscription.T | undefined;
};

/** Plan-specific explanation shown inside DatasetLimitReachedModal. */
export function DatasetLimitReachedMessage({ subscription }: Props): ReactNode {
  if (subscription === undefined) {
    return (
      <Text>
        <Trans>
          Your workspace is on the Free plan, which supports up to 5 datasets.
          Upgrade to our Starter or Impact plan to increase the number of
          datasets you can add to your workspace.
        </Trans>
      </Text>
    );
  }
  const maxDatasets = subscription.maxDatasetsAllowed;
  if (subscription.featurePlanType === "free") {
    return (
      <Text>
        <Trans>
          Your current plan only supports up to {maxDatasets} datasets. Upgrade
          to our Starter or Impact plan to increase the number of datasets you
          can add to your workspace.
        </Trans>
      </Text>
    );
  }
  if (subscription.featurePlanType === "basic") {
    return (
      <Text>
        <Trans>
          Your current plan only supports up to {maxDatasets} datasets. Upgrade
          to our Impact plan to increase the number of datasets you can add to
          your workspace.
        </Trans>
      </Text>
    );
  }
  return (
    <Text>
      <Trans>
        Your current plan only supports up to {maxDatasets} datasets. To
        increase the number of datasets you can add to your workspace you can
        purchase more seats. Each seat allows you to add 10 more datasets!
      </Trans>
    </Text>
  );
}
