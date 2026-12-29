import { Trans } from "@lingui/react/macro";
import { Text } from "@mantine/core";
import type { ColumnPick } from "@/views/DataManagerApp/ApplyDictionariesView/applyDictionariesReducer/applyDictionariesReducer";
import type { ReactNode } from "react";

type Props = Pick<ColumnPick, "direction">;

/** Explains the direction detected from data when in reference mode. */
export function DirectionNote({ direction }: Readonly<Props>): ReactNode {
  return (
    <Text size="xs" c="dimmed">
      {direction === "decode" ? (
        <Trans>Chosen from the data: these are source values.</Trans>
      ) : (
        <Trans>Chosen from the data: these are target values.</Trans>
      )}
    </Text>
  );
}
