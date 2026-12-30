import { useLingui } from "@lingui/react/macro";
import { Stack, Text } from "@mantine/core";
import type { ReactNode } from "react";

type Props = { isSameAuthor: boolean; isSavedPage: boolean; canCopy: boolean };

/** Describes who saved and which edits remain in DataPageConflictBand. */
export function DataPageConflictMessage(props: Readonly<Props>): ReactNode {
  const { isSameAuthor, isSavedPage, canCopy } = props;
  const { t } = useLingui();
  return (
    <Stack gap="xxs">
      <Text size="sm" fw={650}>
        {isSameAuthor
          ? t`This page was changed in another tab or on another device.`
          : t`Someone else changed this page`}
      </Text>
      <Text fz={13} c="var(--mantine-color-neutral-palette-7)">
        {isSavedPage && !canCopy
          ? t`Your last changes are not saved. Copy any text you need before switching versions.`
          : t`Your last changes are not saved.`}
      </Text>
    </Stack>
  );
}
