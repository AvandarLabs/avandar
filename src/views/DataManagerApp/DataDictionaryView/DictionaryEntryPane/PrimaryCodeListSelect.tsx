import { useLingui } from "@lingui/react/macro";
import { Select } from "@mantine/core";
import { DataDictionary } from "$/models/dataDictionaries/DataDictionary/DataDictionary";
import { findEntryIssue } from "@/views/DataManagerApp/DataDictionaryView/DictionaryEntryPane/findEntryIssue";
import { useDictionaryCopy } from "@/views/DataManagerApp/DataDictionaryView/useDictionaryCopy";
import type { DataDictionaryCodeList } from "$/models/dataDictionaries/DataDictionaryCodeList/DataDictionaryCodeList";
import type { DataDictionaryEntry } from "$/models/dataDictionaries/DataDictionaryEntry/DataDictionaryEntry";
import type { ReactNode } from "react";

/** The Code list select's value for "make a new list for this entry". */
const NEW_CODE_LIST_VALUE = "__new__";

type Props = {
  draft: DataDictionary.Draft;
  entry: DataDictionary.EntryDraft;
  issues: readonly DataDictionary.DraftIssue[];
  canEdit: boolean;
  onDraftChange: (draft: DataDictionary.Draft) => void;
};

/** The draft after the Code list select picks a list, or a new one. */
function _applyPrimaryChange(
  options: Readonly<{
    draft: DataDictionary.Draft;
    entryId: DataDictionaryEntry.Id;
    value: string | null;
  }>,
): DataDictionary.Draft {
  const { draft, entryId, value } = options;
  if (value === NEW_CODE_LIST_VALUE) {
    return DataDictionary.addCodeListForEntry(draft, entryId).draft;
  }
  return DataDictionary.setPrimaryCodeList(draft, {
    entryId,
    codeListId: (value ?? undefined) as DataDictionaryCodeList.Id | undefined,
  });
}

/** The Code list select, including the option to make a new list. */
export function PrimaryCodeListSelect({
  draft,
  entry,
  issues,
  canEdit,
  onDraftChange,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const copy = useDictionaryCopy();
  const primaryIssue = findEntryIssue({
    issues,
    entryId: entry.id,
    types: ["entry_primary_required"],
  });

  return (
    <Select
      label={t`Code list`}
      placeholder={t`No code list`}
      value={DataDictionary.getPrimaryCodeListId(entry) ?? null}
      disabled={!canEdit}
      clearable
      error={primaryIssue ? copy.describeIssue(primaryIssue) : undefined}
      data={[
        ...draft.codeLists.map((list) => {
          return { value: list.id, label: list.name };
        }),
        { value: NEW_CODE_LIST_VALUE, label: t`New code list for this entry` },
      ]}
      onChange={(value: string | null) => {
        onDraftChange(_applyPrimaryChange({ draft, entryId: entry.id, value }));
      }}
    />
  );
}
