import { useLingui } from "@lingui/react/macro";
import { MultiSelect } from "@mantine/core";
import { DataDictionary } from "$/models/dataDictionaries/DataDictionary/DataDictionary";
import type { DataDictionaryCodeList } from "$/models/dataDictionaries/DataDictionaryCodeList/DataDictionaryCodeList";
import type { ReactNode } from "react";

type Props = {
  draft: DataDictionary.Draft;
  entry: DataDictionary.EntryDraft;
  canEdit: boolean;
  onDraftChange: (draft: DataDictionary.Draft) => void;
};

/** The code lists an entry also recognizes besides its primary one. */
export function OtherCodeListsSelect({
  draft,
  entry,
  canEdit,
  onDraftChange,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const primaryId = DataDictionary.getPrimaryCodeListId(entry);

  return (
    <MultiSelect
      label={t`Also recognizes these code lists`}
      description={t`For data that writes the same values another way, such as M and F instead of 1 and 2.`}
      value={entry.codings
        .filter((coding) => {
          return !coding.isPrimary;
        })
        .map((coding) => {
          return coding.codeListId;
        })}
      data={draft.codeLists
        .filter((list) => {
          return list.id !== primaryId;
        })
        .map((list) => {
          return { value: list.id, label: list.name };
        })}
      disabled={!canEdit}
      onChange={(codeListIds) => {
        onDraftChange(
          DataDictionary.setOtherCodeLists(draft, {
            entryId: entry.id,
            codeListIds: codeListIds as DataDictionaryCodeList.Id[],
          }),
        );
      }}
    />
  );
}
