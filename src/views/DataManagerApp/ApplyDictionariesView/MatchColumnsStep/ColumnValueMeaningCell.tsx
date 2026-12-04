import { Trans } from "@lingui/react/macro";
import { Text } from "@mantine/core";
import type { DataDictionaryCodeList } from "$/models/dataDictionaries/DataDictionaryCodeList/DataDictionaryCodeList";
import type { DictionaryBinding } from "$/models/dataDictionaries/DictionaryBinding/DictionaryBinding";
import type { ReactNode } from "react";

/** The pair a value stands for, and whether an accepted spelling found it. */
export type FoundPair = {
  pair: DataDictionaryCodeList.Pair;
  isAcceptedSpelling: boolean;
};

type Props = {
  found: FoundPair | undefined;
  direction: DictionaryBinding.Direction;
  mode: DictionaryBinding.Mode;
};

/** Renders what one column value maps to or becomes in ColumnValuesTable. */
export function ColumnValueMeaningCell(props: Readonly<Props>): ReactNode {
  if (!props.found) {
    return (
      <Text size="sm" c="warning.8">
        {props.mode === "convert" ? (
          <Trans>Not in the list, kept as is</Trans>
        ) : (
          <Trans>Not in the list</Trans>
        )}
      </Text>
    );
  }
  const { pair, isAcceptedSpelling } = props.found;
  const { code } = pair;
  if (props.direction === "encode") {
    return (
      <>
        {props.mode === "convert" ? code : <Trans>source value {code}</Trans>}
        {isAcceptedSpelling ? (
          <Text span size="xs" c="dimmed">
            {" "}
            <Trans>(accepted spelling)</Trans>
          </Text>
        ) : null}
      </>
    );
  }
  return pair.label.trim() === "" ? (
    <Text size="sm" c="dimmed" fs="italic">
      {props.mode === "convert" ? (
        <Trans>No target value yet, kept as is</Trans>
      ) : (
        <Trans>No target value yet</Trans>
      )}
    </Text>
  ) : (
    pair.label
  );
}
