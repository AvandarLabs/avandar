import { Trans } from "@lingui/react/macro";
import { Stack, Text } from "@mantine/core";
import type { ReactNode } from "react";

type Props = Readonly<{ hasColumns: boolean }>;

/** Says why there is nothing to filter on. */
export function NoFilterableColumns({ hasColumns }: Props): ReactNode {
  return (
    <Stack gap="xs">
      <Text size="sm" c="neutral.6">
        {hasColumns ? (
          <Trans>Fields that keep every value cannot be filtered on.</Trans>
        ) : (
          <Trans>Select a data source to add filters.</Trans>
        )}
      </Text>
    </Stack>
  );
}
