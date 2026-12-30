import { useLingui } from "@lingui/react/macro";
import { Box, Text } from "@mantine/core";
import css from "./PageNotice.module.css";
import type { ReactNode, Ref } from "react";

/** Explains why editing stopped and how to preserve text. */
export function EditRefusalNotice({
  bandRef,
}: Readonly<{ bandRef: Ref<HTMLDivElement> }>): ReactNode {
  const { t } = useLingui();
  return (
    <Box ref={bandRef} className={css.band} tabIndex={-1} role="alert">
      <Text fw={600}>{t`You can no longer edit this dashboard`}</Text>
      <Text size="sm">
        {t`Your access was removed or the dashboard was deleted. Copy any text you want to keep. Ask the dashboard's owner or your workspace admin for access.`}
      </Text>
    </Box>
  );
}
