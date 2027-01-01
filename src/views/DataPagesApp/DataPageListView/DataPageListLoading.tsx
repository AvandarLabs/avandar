import { useLingui } from "@lingui/react/macro";
import { Skeleton, Stack } from "@mantine/core";
import type { ReactNode } from "react";

/** Shows placeholders while the workspace page list loads. */
export function DataPageListLoading(): ReactNode {
  const { t } = useLingui();
  return (
    <Stack aria-busy="true" aria-label={t`Loading pages`}>
      {Array.from({ length: 6 }, (_, index) => {
        return <Skeleton key={index} height={48} />;
      })}
    </Stack>
  );
}
