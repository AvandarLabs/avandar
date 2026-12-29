import { useLingui } from "@lingui/react/macro";
import { Select } from "@mantine/core";
import { useDictionaryNames } from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/MappingPane/useDictionaryNames";
import type { DataDictionaryEntry } from "$/models/dataDictionaries/DataDictionaryEntry/DataDictionaryEntry";
import type { CrosswalkDraft } from "@/lib/crosswalks/CrosswalkDraft/CrosswalkDraft";
import type {
  CrosswalkAction,
  CrosswalkContext,
} from "@/views/DataManagerApp/CrosswalkView/crosswalkReducer/crosswalkReducer.types";
import type { ComboboxData } from "@mantine/core";
import type { Dispatch, ReactNode } from "react";

/** The entry Select's value for "No code list". */
const NO_ENTRY = "";

type Props = {
  column: CrosswalkDraft.Column;
  context: CrosswalkContext;
  dispatch: Dispatch<CrosswalkAction>;
};

/**
 * The catalog entries offered: those with a code list, plus the current one
 * even when it has none, ordered by dictionary rank and position.
 */
function _entriesToOffer({
  context,
  currentEntryId,
}: Readonly<{
  context: CrosswalkContext;
  currentEntryId: DataDictionaryEntry.Id | undefined;
}>) {
  return [...context.entriesById.values()]
    .filter((entry) => {
      return entry.codeLists.length > 0 || entry.entryId === currentEntryId;
    })
    .sort((entryA, entryB) => {
      return (
        entryA.dictionaryRank - entryB.dictionaryRank ||
        entryA.position - entryB.position
      );
    });
}

/**
 * The entry Select's options: "No code list", then every entry with a code
 * list, grouped by dictionary in the user's dictionary order. The entry
 * that governs the column now is always listed, so the Select never shows
 * blank: even when it has no code list, or is no longer in the catalog.
 */
function useEntryOptions({
  context,
  currentEntryId,
}: Readonly<{
  context: CrosswalkContext;
  currentEntryId: DataDictionaryEntry.Id | undefined;
}>): ComboboxData {
  const { t } = useLingui();
  const dictionaryNames = useDictionaryNames();
  const entries = _entriesToOffer({ context, currentEntryId });
  const dictionaryIds = [
    ...new Set(
      entries.map((entry) => {
        return entry.dictionaryId;
      }),
    ),
  ];
  const groups = dictionaryIds.map((dictionaryId) => {
    return {
      group: dictionaryNames.get(dictionaryId) ?? "",
      items: entries
        .filter((entry) => {
          return entry.dictionaryId === dictionaryId;
        })
        .map((entry) => {
          return { value: entry.entryId, label: entry.entryName };
        }),
    };
  });
  const isCurrentMissing =
    currentEntryId !== undefined && !context.entriesById.has(currentEntryId);
  return [
    { value: NO_ENTRY, label: t`No code list` },
    ...groups,
    ...(isCurrentMissing
      ? [{ value: currentEntryId, label: t`Entry no longer available` }]
      : []),
  ];
}

/** Select assigning or clearing the dictionary entry governing a column. */
export function EntrySelect({
  column,
  context,
  dispatch,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const options = useEntryOptions({ context, currentEntryId: column.entryId });
  return (
    <Select
      size="xs"
      label={t`Dictionary entry`}
      searchable
      allowDeselect={false}
      value={column.entryId ?? NO_ENTRY}
      data={options}
      onChange={(value) => {
        const entryId = value ? (value as DataDictionaryEntry.Id) : null;
        if (entryId !== (column.entryId ?? null)) {
          dispatch({
            type: "column_changed",
            columnId: column.id,
            changes: { entryId },
            context,
          });
        }
      }}
    />
  );
}
