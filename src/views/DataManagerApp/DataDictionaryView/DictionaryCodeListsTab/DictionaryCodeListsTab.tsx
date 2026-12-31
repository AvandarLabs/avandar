import { propEq } from "@avandar/utils";
import { Trans } from "@lingui/react/macro";
import { Text } from "@mantine/core";
import { CodeListDetail } from "@/views/DataManagerApp/DataDictionaryView/DictionaryCodeListsTab/CodeListDetail";
import { CodeListNav } from "@/views/DataManagerApp/DataDictionaryView/DictionaryCodeListsTab/CodeListNav";
import css from "@/views/DataManagerApp/DataDictionaryView/DictionaryCodeListsTab/DictionaryCodeListsTab.module.css";
import type { DataDictionary } from "$/models/dataDictionaries/DataDictionary/DataDictionary";
import type { DataDictionaryCodeList } from "$/models/dataDictionaries/DataDictionaryCodeList/DataDictionaryCodeList";
import type { ReactNode } from "react";

type Props = {
  draft: DataDictionary.Draft;
  issues: readonly DataDictionary.DraftIssue[];
  canEdit: boolean;
  selectedCodeListId: DataDictionaryCodeList.Id | undefined;
  onSelectCodeList: (codeListId: DataDictionaryCodeList.Id) => void;
  onDraftChange: (draft: DataDictionary.Draft) => void;
};

/** Every code list in the dictionary beside the selected list's editor. */
export function DictionaryCodeListsTab({
  draft,
  issues,
  canEdit,
  selectedCodeListId,
  onSelectCodeList,
  onDraftChange,
}: Readonly<Props>): ReactNode {
  const selected =
    draft.codeLists.find(propEq("id", selectedCodeListId)) ??
    draft.codeLists[0];

  return (
    <div className={css.dictionaryCodeListsTab}>
      <CodeListNav
        draft={draft}
        selectedCodeListId={selected?.id}
        canEdit={canEdit}
        onSelectCodeList={onSelectCodeList}
        onDraftChange={onDraftChange}
      />
      {selected ? (
        <CodeListDetail
          key={selected.id}
          draft={draft}
          list={selected}
          issues={issues}
          canEdit={canEdit}
          onDraftChange={onDraftChange}
        />
      ) : (
        <Text c="dimmed">
          <Trans>
            No code lists yet. A code list holds values such as 1 = Male, and
            any entry can use it.
          </Trans>
        </Text>
      )}
    </div>
  );
}
