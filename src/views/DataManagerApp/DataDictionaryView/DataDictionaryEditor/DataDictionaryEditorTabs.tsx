import { Tabs } from "@avandar/ui";
import { useLingui } from "@lingui/react/macro";
import css from "@/views/DataManagerApp/DataDictionaryView/DataDictionaryEditor/DataDictionaryEditor.module.css";
import { DictionaryCodeListsTab } from "@/views/DataManagerApp/DataDictionaryView/DictionaryCodeListsTab/DictionaryCodeListsTab";
import { DictionaryEntriesTab } from "@/views/DataManagerApp/DataDictionaryView/DictionaryEntriesTab/DictionaryEntriesTab";
import { DictionaryUsedByTab } from "@/views/DataManagerApp/DataDictionaryView/DictionaryUsedByTab/DictionaryUsedByTab";
import type { DataDictionary } from "$/models/dataDictionaries/DataDictionary/DataDictionary";
import type { EditorSelection } from "@/views/DataManagerApp/DataDictionaryView/DataDictionaryEditor/useEditorSelection";
import type { DictionaryUsage } from "@/views/DataManagerApp/DataDictionaryView/useDictionaryUsage/useDictionaryUsage";
import type { ReactNode } from "react";

const TAB_IDS = ["entries", "code-lists", "used-by"] as const;

/** The tabs of the Dictionary view. */
export type DataDictionaryTabId = (typeof TAB_IDS)[number];

type Props = {
  draft: DataDictionary.Draft;
  issues: readonly DataDictionary.DraftIssue[];
  canEdit: boolean;
  selection: EditorSelection;
  /** The datasets the dictionary is applied to. */
  usage: DictionaryUsage;
  onDraftChange: (draft: DataDictionary.Draft) => void;
};

function useTabHeaders({
  draft,
  usage,
}: Readonly<{
  draft: DataDictionary.Draft;
  usage: DictionaryUsage;
}>): Record<DataDictionaryTabId, string> {
  const { t, i18n } = useLingui();
  const entryCount = draft.entries.length;
  const codeListCount = draft.codeLists.length;
  const usedByCount = i18n.number(usage.rows.length);
  // No count until the datasets are read, so it never says 0 by mistake.
  const usedByHeader =
    usage.isLoading || usage.hasError
      ? t`Used by`
      : t`Used by · ${usedByCount}`;
  return {
    entries: t`Entries · ${entryCount}`,
    "code-lists": t`Code lists · ${codeListCount}`,
    "used-by": usedByHeader,
  };
}

/** The Entries, Code lists, and Used by tabs of one dictionary. */
export function DataDictionaryEditorTabs(props: Readonly<Props>): ReactNode {
  const { draft, issues, canEdit, selection, usage, onDraftChange } = props;
  const tabHeaders = useTabHeaders({ draft, usage });

  return (
    <Tabs
      tabIds={TAB_IDS}
      value={selection.activeTab}
      onTabChange={selection.setActiveTab}
      classNames={{ list: css.dataDictionaryEditorTabList }}
      renderTabHeader={tabHeaders}
      renderTabPanel={{
        entries: () => {
          return (
            <DictionaryEntriesTab
              draft={draft}
              issues={issues}
              canEdit={canEdit}
              onDraftChange={onDraftChange}
              onOpenCodeList={selection.openCodeList}
            />
          );
        },
        "code-lists": () => {
          return (
            <DictionaryCodeListsTab
              draft={draft}
              issues={issues}
              canEdit={canEdit}
              selectedCodeListId={selection.selectedCodeListId}
              onSelectCodeList={selection.setSelectedCodeListId}
              onDraftChange={onDraftChange}
            />
          );
        },
        "used-by": () => {
          return <DictionaryUsedByTab usage={usage} />;
        },
      }}
    />
  );
}
