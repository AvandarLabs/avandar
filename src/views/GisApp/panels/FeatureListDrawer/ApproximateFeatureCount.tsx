import { Trans } from "@lingui/react/macro";
import { Stack, Text } from "@mantine/core";
import { FeatureCountText } from "@/views/GisApp/panels/FeatureListDrawer/FeatureCountText";
import css from "@/views/GisApp/panels/FeatureListDrawer/FeatureListDrawer.module.css";
import type { ReactNode } from "react";

/**
 * Smallest count an approximate-location layer shows exactly. Below it the
 * drawer says "Fewer than 5 features", since a small exact count can point
 * at individual people even when their locations are jittered.
 */
const MIN_EXACT_APPROXIMATE_COUNT = 5;

type Props = { count: number };

/** The count, suppressed below a minimum, and why rows are not listed. */
export function ApproximateFeatureCount({ count }: Readonly<Props>): ReactNode {
  return (
    <Stack gap={4} className={css.featureListMessage}>
      {count < MIN_EXACT_APPROXIMATE_COUNT ? (
        <Text size="sm" fw={600}>
          <Trans>Fewer than {MIN_EXACT_APPROXIMATE_COUNT} features</Trans>
        </Text>
      ) : (
        <FeatureCountText count={count} />
      )}
      <Text size="sm" c="dimmed">
        <Trans>
          This layer shows approximate locations, so its features are not listed
          one by one. Listing exact rows would undo that protection.
        </Trans>
      </Text>
    </Stack>
  );
}
