import { Trans, useLingui } from "@lingui/react/macro";
import { Table } from "@mantine/core";
import { ColumnProfile } from "$/models/dataDictionaries/ColumnProfile/ColumnProfile";
import { ColumnValueMeaningCell } from "@/views/DataManagerApp/ApplyDictionariesView/MatchColumnsStep/ColumnValueMeaningCell";
import type { DataDictionaryCodeList } from "$/models/dataDictionaries/DataDictionaryCodeList/DataDictionaryCodeList";
import type { DictionaryBinding } from "$/models/dataDictionaries/DictionaryBinding/DictionaryBinding";
import type { FoundPair } from "@/views/DataManagerApp/ApplyDictionariesView/MatchColumnsStep/ColumnValueMeaningCell";
import type { ReactNode } from "react";

type Props = {
  values: readonly ColumnProfile.Value[];
  pairs: readonly DataDictionaryCodeList.Pair[];
  direction: DictionaryBinding.Direction;
  mode: DictionaryBinding.Mode;
};

function _isSameValue({
  spelling,
  key,
}: {
  spelling: string;
  key: string;
}): boolean {
  return (
    spelling.trim() !== "" && ColumnProfile.getComparisonKey(spelling) === key
  );
}

function _matchPair({
  pair,
  key,
  direction,
}: {
  pair: DataDictionaryCodeList.Pair;
  key: string;
  direction: Props["direction"];
}): FoundPair | undefined {
  const primary = direction === "decode" ? pair.code : pair.label;
  if (_isSameValue({ spelling: primary, key })) {
    return { pair, isAcceptedSpelling: false };
  }
  if (
    direction === "encode" &&
    pair.acceptedSpellings.some((spelling) => {
      return _isSameValue({ spelling, key });
    })
  ) {
    return { pair, isAcceptedSpelling: true };
  }
  return undefined;
}

function _findPair({
  value,
  props,
}: {
  value: string;
  props: Readonly<Props>;
}): FoundPair | undefined {
  const key = ColumnProfile.getComparisonKey(value);
  let foundPair: FoundPair | undefined;
  props.pairs.some((pair) => {
    foundPair = _matchPair({ pair, key, direction: props.direction });
    return foundPair !== undefined;
  });
  return foundPair;
}

/**
 * Each value in a column, its rows, and what the code list says it maps to,
 * or, when the column converts, what it becomes. Accepted spellings are
 * marked, and a value the list does not hold says it is kept as is.
 */
export function ColumnValuesTable(props: Readonly<Props>): ReactNode {
  const { i18n } = useLingui();
  return (
    <Table verticalSpacing={4} fz="sm">
      <Table.Thead>
        <Table.Tr>
          <Table.Th>
            <Trans>Value in data</Trans>
          </Table.Th>
          <Table.Th ta="end">
            <Trans>Rows</Trans>
          </Table.Th>
          <Table.Th>
            {props.mode === "convert" ? (
              <Trans>Becomes</Trans>
            ) : (
              <Trans>Means</Trans>
            )}
          </Table.Th>
        </Table.Tr>
      </Table.Thead>
      <Table.Tbody>
        {props.values.map((item) => {
          return (
            <Table.Tr key={item.value}>
              <Table.Td fw={600}>{item.value}</Table.Td>
              <Table.Td ta="end">{i18n.number(item.rowCount)}</Table.Td>
              <Table.Td>
                <ColumnValueMeaningCell
                  found={_findPair({ value: item.value, props })}
                  direction={props.direction}
                  mode={props.mode}
                />
              </Table.Td>
            </Table.Tr>
          );
        })}
      </Table.Tbody>
    </Table>
  );
}
