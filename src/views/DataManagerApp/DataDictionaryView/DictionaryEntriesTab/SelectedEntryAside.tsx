import { useLingui } from "@lingui/react/macro";
import css from "@/views/DataManagerApp/DataDictionaryView/DictionaryEntriesTab/DictionaryEntriesTab.module.css";
import { DictionaryEntryPane } from "@/views/DataManagerApp/DataDictionaryView/DictionaryEntryPane/DictionaryEntryPane";
import type { DataDictionary } from "$/models/dataDictionaries/DataDictionary/DataDictionary";
import type { DataDictionaryCodeList } from "$/models/dataDictionaries/DataDictionaryCodeList/DataDictionaryCodeList";
import type { ReactNode } from "react";

type Props = {
  draft: DataDictionary.Draft;
  entry: DataDictionary.EntryDraft;
  issues: readonly DataDictionary.DraftIssue[];
  canEdit: boolean;
  onDraftChange: (draft: DataDictionary.Draft) => void;
  onOpenCodeList: (codeListId: DataDictionaryCodeList.Id) => void;
};

/** The pane that edits the selected entry, labelled for assistive tech. */
export function SelectedEntryAside(props: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const entryName = props.entry.name || t`entry`;

  return (
    <aside
      className={css.dictionaryEntriesTabPane}
      aria-label={t`Edit ${entryName}`}
    >
      <DictionaryEntryPane
        key={props.entry.id}
        draft={props.draft}
        entry={props.entry}
        issues={props.issues}
        canEdit={props.canEdit}
        onDraftChange={props.onDraftChange}
        onOpenCodeList={props.onOpenCodeList}
      />
    </aside>
  );
}
