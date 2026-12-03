import { Trans } from "@lingui/react/macro";
import { Stack, Text } from "@mantine/core";
import type { ReactNode } from "react";

type Props = {
  dictionaryName: string;
  entryName: string;
  codeListName: string | undefined;
};

/** Shows which dictionary, entry, and optional code list is being applied. */
export function AppliedFromSummary(props: Readonly<Props>): ReactNode {
  const { dictionaryName, entryName, codeListName } = props;
  return (
    <Stack gap={4}>
      <Text size="xs" fw={600} c="dimmed">
        <Trans>Applying</Trans>
      </Text>
      <Text size="sm" fw={500}>
        <Trans>
          {dictionaryName} › {entryName}
        </Trans>
      </Text>
      {codeListName ? (
        <Text size="xs" c="dimmed">
          <Trans>Code list: {codeListName}</Trans>
        </Text>
      ) : null}
    </Stack>
  );
}
