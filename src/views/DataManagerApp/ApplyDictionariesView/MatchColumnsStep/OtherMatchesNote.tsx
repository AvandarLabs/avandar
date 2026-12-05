import { Trans } from "@lingui/react/macro";
import { Text } from "@mantine/core";
import type { ColumnPick } from "@/views/DataManagerApp/ApplyDictionariesView/applyDictionariesReducer/applyDictionariesReducer";
import type { ApplyLookups } from "@/views/DataManagerApp/ApplyDictionariesView/applyLookups";
import type { ApplyColumnRow } from "@/views/DataManagerApp/ApplyDictionariesView/useApplyFlow";
import type { ReactNode } from "react";

type Props = {
  row: ApplyColumnRow;
  pick: ColumnPick | undefined;
  lookups: ApplyLookups;
};

/** Lists other dictionary entries that also match the selected column. */
export function OtherMatchesNote(props: Readonly<Props>): ReactNode {
  const others = props.row.matches.filter((match) => {
    return match.entryId !== props.pick?.entryId;
  });
  if (others.length === 0) {
    return null;
  }
  const names = others
    .map((match) => {
      const dictionaryName = props.lookups.dictionaryNames.get(
        match.dictionaryId,
      );
      return `${dictionaryName ?? ""} › ${match.entryName}`;
    })
    .join(", ");
  return (
    <Text size="xs" c="dimmed">
      <Trans>Also matches {names}.</Trans>
    </Text>
  );
}
