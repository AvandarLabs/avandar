import { Plural } from "@lingui/react/macro";
import { Text } from "@mantine/core";
import type { ReactNode } from "react";

type Props = { count: number };

/** Displays a localized pluralized feature count in the feature list drawer. */
export function FeatureCountText({ count }: Readonly<Props>): ReactNode {
  return (
    <Text size="sm" fw={600}>
      <Plural value={count} one="# feature" other="# features" />
    </Text>
  );
}
