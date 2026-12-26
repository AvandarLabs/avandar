import { useMemo } from "react";
import { DataDictionary } from "$/models/dataDictionaries/DataDictionary/DataDictionary";
import { AppView } from "@/components/layouts/AppView/AppView";
import { AppViewBody } from "@/components/layouts/AppView/AppViewBody/AppViewBody";
import { useHasPermission } from "@/hooks/permissions/useHasPermission/useHasPermission";
import { DataDictionaryEditorSaveBar } from "@/views/DataManagerApp/DataDictionaryView/DataDictionaryEditor/DataDictionaryEditorSaveBar";
import { DataDictionaryEditorTabs } from "@/views/DataManagerApp/DataDictionaryView/DataDictionaryEditor/DataDictionaryEditorTabs";
import { useEditorSelection } from "@/views/DataManagerApp/DataDictionaryView/DataDictionaryEditor/useEditorSelection";
import { DataDictionaryHeader } from "@/views/DataManagerApp/DataDictionaryView/DataDictionaryHeader/DataDictionaryHeader";
import { DataDictionaryRail } from "@/views/DataManagerApp/DataDictionaryView/DataDictionaryRail/DataDictionaryRail";
import { useDataDictionaryDraft } from "@/views/DataManagerApp/DataDictionaryView/useDataDictionaryDraft/useDataDictionaryDraft";
import { useDictionaryUsage } from "@/views/DataManagerApp/DataDictionaryView/useDictionaryUsage/useDictionaryUsage";
import type { ReactNode } from "react";

type Props = {
  dictionary: DataDictionary.T;
  savedDraft: DataDictionary.Draft;
};

function useDataDictionaryEditorState({
  dictionary,
  savedDraft,
}: Readonly<{
  dictionary: DataDictionary.T;
  savedDraft: DataDictionary.Draft;
}>) {
  const canEdit = useHasPermission("data_sources__can_edit_dictionaries");
  const draftState = useDataDictionaryDraft(savedDraft);
  const issues = useMemo(() => {
    return DataDictionary.findDraftIssues(draftState.draft);
  }, [draftState.draft]);
  const selection = useEditorSelection(draftState.draft);
  const usage = useDictionaryUsage({
    dictionaryId: dictionary.id,
    dictionaryName: dictionary.name,
    currentVersion: dictionary.version,
  });
  const usedByCount =
    usage.isLoading || usage.hasError ? undefined : usage.rows.length;
  return { canEdit, ...draftState, issues, selection, usage, usedByCount };
}

/**
 * Edits one dictionary. Entries and code lists are edited as one draft and
 * saved together from the save bar. The rail appears on the Used by tab
 * only, so the entry and code list editors get the full width for their
 * own side panes.
 */
export function DataDictionaryEditor({
  dictionary,
  savedDraft,
}: Readonly<Props>): ReactNode {
  const state = useDataDictionaryEditorState({ dictionary, savedDraft });
  const rail =
    state.selection.activeTab === "used-by" ? (
      <DataDictionaryRail dictionary={dictionary} />
    ) : undefined;

  return (
    <AppView>
      <DataDictionaryHeader
        dictionary={dictionary}
        draft={state.draft}
        canEdit={state.canEdit}
        usedByCount={state.usedByCount}
      />
      <AppViewBody rail={rail}>
        <DataDictionaryEditorTabs
          draft={state.draft}
          issues={state.issues}
          canEdit={state.canEdit}
          selection={state.selection}
          usage={state.usage}
          onDraftChange={state.setDraft}
        />
        <DataDictionaryEditorSaveBar
          isDirty={state.isDirty}
          dictionaryId={dictionary.id}
          draft={state.draft}
          issues={state.issues}
          onDiscard={state.discard}
          onSaved={state.markSaved}
        />
      </AppViewBody>
    </AppView>
  );
}
