import { useLingui } from "@lingui/react/macro";
import { Box, Skeleton, Stack } from "@mantine/core";
import { AppSlate } from "@/components/layouts/AppSlate/AppSlate";
import css from "@/views/DataPageView/page/DataPageSkeleton/DataPageSkeleton.module.css";
import type { ReactNode } from "react";

/** The outline of a page while it loads. It waits a moment before it shows. */
export function DataPageSkeleton({
  withToolbar = true,
}: Readonly<{ withToolbar?: boolean }>): ReactNode {
  const { t } = useLingui();
  const skeleton = (
    <Stack
      className={css.dataPageSkeleton}
      gap="md"
      role="status"
      aria-label={t`Loading the page`}
    >
      <Skeleton h={36} w="55%" mb="md" />
      <Skeleton h={14} w="70%" />
      <Skeleton h={14} w="64%" />
      <Skeleton h={14} w="40%" />
    </Stack>
  );
  return withToolbar ? (
    <AppSlate title={t`Page`} containerProps={{ bg: "white" }}>
      {skeleton}
    </AppSlate>
  ) : (
    <Box bg="var(--ava-surface-raised)">{skeleton}</Box>
  );
}
