import { Trans } from "@lingui/react/macro";
import { Stack, Text } from "@mantine/core";
import type { ReactNode } from "react";

type Props = {
  description: string | undefined;
};

/** Details shown when a picked dictionary entry has no code list. */
export function DescriptionOnlyDetails({
  description,
}: Readonly<Props>): ReactNode {
  return (
    <Stack gap={4}>
      <Text size="xs" fw={600} c="dimmed">
        <Trans>Description added to the column</Trans>
      </Text>
      <Text size="sm">{description || <Trans>No description yet</Trans>}</Text>
      <Text size="xs" c="dimmed">
        <Trans>
          This entry has no values, so only its description is attached.
        </Trans>
      </Text>
    </Stack>
  );
}
