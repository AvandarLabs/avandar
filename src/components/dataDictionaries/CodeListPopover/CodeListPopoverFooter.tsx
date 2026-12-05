import { Trans } from "@lingui/react/macro";
import { Stack, Text } from "@mantine/core";
import { CodeListConvertedSentence } from "@/components/dataDictionaries/CodeListPopover/CodeListConvertedSentence";
import { CodeListPinnedSentence } from "@/components/dataDictionaries/CodeListPopover/CodeListPinnedSentence";
import type { ColumnCodes } from "$/models/dataDictionaries/ColumnCodes/ColumnCodes";
import type { ReactNode } from "react";

type Props = {
  codes: ColumnCodes.T;
};

/**
 * Where a column's code list came from and what it did to the values:
 * attached as reference, or converted, with the pinned version and the
 * kept original values when they apply. The foot of `CodeListPopover`.
 */
export function CodeListPopoverFooter({ codes }: Readonly<Props>): ReactNode {
  const { dictionaryName, entryName } = codes;
  if (codes.mode === "reference") {
    return (
      <Text size="xs" c="dimmed">
        <Trans>
          From {dictionaryName} › {entryName}. Attached as reference. The values
          in the data are unchanged.
        </Trans>
      </Text>
    );
  }
  return (
    <Stack gap={4}>
      <Text size="xs" c="dimmed">
        <CodeListConvertedSentence codes={codes} />{" "}
        {codes.isPinned ? <CodeListPinnedSentence codes={codes} /> : null}
      </Text>
      {codes.keepsOriginal ? (
        <Text size="xs" c="dimmed">
          <Trans>
            The original values are kept beside it, in a column ending in
            _original.
          </Trans>
        </Text>
      ) : null}
    </Stack>
  );
}
