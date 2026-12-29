import { Trans } from "@lingui/react/macro";
import { Text } from "@mantine/core";
import type { ColumnCodes } from "$/models/dataDictionaries/ColumnCodes/ColumnCodes";
import type { ReactNode } from "react";

type Props = {
  pair: ColumnCodes.Pair;
};

/** Displays a code-list pair's label and optional missing-value marker. */
export function CodeListPairLabel({ pair }: Readonly<Props>): ReactNode {
  const label = pair.label.trim();
  return (
    <>
      {label === "" ? (
        <Text span c="dimmed" fs="italic" size="sm">
          <Trans>No target value yet</Trans>
        </Text>
      ) : (
        label
      )}
      {pair.isMissing ? (
        <Text span c="dimmed" size="sm">
          {" "}
          <Trans>(missing value)</Trans>
        </Text>
      ) : null}
    </>
  );
}
