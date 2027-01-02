import { useLingui } from "@lingui/react/macro";
import { Text } from "@mantine/core";
import { PageNoticeBand } from "./PageNoticeBand";
import type { ReactNode, Ref } from "react";

/** Explains why editing stopped and how to preserve text. */
export function EditRefusalNotice({
  bandRef,
}: Readonly<{ bandRef: Ref<HTMLDivElement> }>): ReactNode {
  const { t } = useLingui();
  return (
    <PageNoticeBand bandRef={bandRef}>
      <Text fw={600}>{t`You can no longer edit this dashboard`}</Text>
      <Text size="sm">
        {t`Your access was removed or the dashboard was deleted. Copy any text you want to keep. Ask the dashboard's owner or your workspace admin for access.`}
      </Text>
    </PageNoticeBand>
  );
}
