import { useLingui } from "@lingui/react/macro";
import { Skeleton, Stack } from "@mantine/core";
import type { ReactNode } from "react";

/** Placeholder rows while the first page loads, named for assistive tech. */
export function AssignedToMeLoading(): ReactNode {
  const { t } = useLingui();

  return (
    <Stack gap="xs" aria-busy="true" aria-label={t`Loading records`}>
      <Skeleton height={28} radius="sm" />
      <Skeleton height={28} radius="sm" width="80%" />
      <Skeleton height={28} radius="sm" width="65%" />
    </Stack>
  );
}
