import { Plural, Trans } from "@lingui/react/macro";
import { Text } from "@mantine/core";
import { DataDictionary } from "$/models/dataDictionaries/DataDictionary/DataDictionary";
import type { DataDictionaryCodeList } from "$/models/dataDictionaries/DataDictionaryCodeList/DataDictionaryCodeList";
import type { DataDictionaryEntry } from "$/models/dataDictionaries/DataDictionaryEntry/DataDictionaryEntry";
import type { ReactNode } from "react";

type Props = {
  entry: DataDictionary.EntryDraft;
  listNames: ReadonlyMap<DataDictionaryCodeList.Id, string>;
  unlabeledCounts: ReadonlyMap<DataDictionaryCodeList.Id, number>;
  kindShortLabels: Record<DataDictionaryEntry.Kind, string>;
};

/**
 * Kind, primary code list, and missing-label warning inside
 * `DictionaryEntryRow`.
 */
export function DictionaryEntryKindCell({
  entry,
  listNames,
  unlabeledCounts,
  kindShortLabels,
}: Readonly<Props>): ReactNode {
  const primaryId = DataDictionary.getPrimaryCodeListId(entry);
  const unlabeledCount = entry.codings.reduce((sum, coding) => {
    return sum + (unlabeledCounts.get(coding.codeListId) ?? 0);
  }, 0);

  return (
    <>
      <Text size="sm">{kindShortLabels[entry.kind]}</Text>
      <Text size="xs" c="dimmed">
        {primaryId ? listNames.get(primaryId) : <Trans>Any value</Trans>}
      </Text>
      {unlabeledCount > 0 ? (
        <Text size="xs" c="dimmed">
          <Plural
            value={unlabeledCount}
            one="# value needs a target value"
            other="# values need a target value"
          />
        </Text>
      ) : null}
    </>
  );
}
