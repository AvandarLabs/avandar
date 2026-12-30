import { Trans } from "@lingui/react/macro";
import { Text } from "@mantine/core";
import { match } from "ts-pattern";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { ReactNode } from "react";

type Props = {
  visibility: DataPage.Visibility;
};

/** Describes which audience can access the data page being previewed. */
export function DataPagePreviewVisibilitySummary({
  visibility,
}: Readonly<Props>): ReactNode {
  return (
    <Text size="xs" c="dimmed">
      {match(visibility)
        .with("public", () => {
          return <Trans>This dashboard is published publicly.</Trans>;
        })
        .with("workspace", () => {
          return <Trans>Published to your workspace.</Trans>;
        })
        .with("draft", () => {
          return <Trans>Not yet published. Viewers will not see this.</Trans>;
        })
        .exhaustive()}
    </Text>
  );
}
