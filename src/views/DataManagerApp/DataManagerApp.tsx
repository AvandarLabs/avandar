import { useLingui } from "@lingui/react/macro";
import { useState } from "react";
import { AppSlate } from "@/components/layouts/AppSlate/AppSlate";
import { DataManagerSplitPane } from "@/views/DataManagerApp/DataManagerSplitPane";
import { DataManagerToolbarActions } from "@/views/DataManagerApp/DataManagerToolbarActions/DataManagerToolbarActions";
import { NewDataDictionaryModal } from "@/views/DataManagerApp/NewDataDictionaryModal/NewDataDictionaryModal";
import { useDataManagerLists } from "@/views/DataManagerApp/useDataManagerLists/useDataManagerLists";
import { useListPaneToggle } from "@/views/DataManagerApp/useListPaneToggle/useListPaneToggle";

/**
 * Data Sources: the list of datasets, dictionaries, and crosswalks beside
 * whichever one is open.
 *
 * On a phone the two do not fit side by side, so only one shows at a time.
 * The list shows on the app's home while there are datasets to pick from;
 * any page under it, such as a dataset or the import flow, takes the whole
 * width instead. A task view, such as learning a dictionary, hides the list
 * until Show list brings it back.
 */
export function DataManagerApp(): JSX.Element {
  const lists = useDataManagerLists();
  const [isNewDictionaryOpen, setIsNewDictionaryOpen] = useState(false);
  const { t } = useLingui();
  const listPane = useListPaneToggle();
  const listToggle = listPane.isToggleOffered
    ? {
        isListShown: listPane.isListShown,
        onToggle: listPane.onToggleList,
      }
    : undefined;

  return (
    <AppSlate
      title={t`Data Sources`}
      toolbarButtonSection={
        <DataManagerToolbarActions
          onNewDictionary={() => {
            setIsNewDictionaryOpen(true);
          }}
          listToggle={listToggle}
        />
      }
    >
      <DataManagerSplitPane
        lists={lists}
        isListShown={listPane.isListShown}
      />
      <NewDataDictionaryModal
        opened={isNewDictionaryOpen}
        onClose={() => {
          setIsNewDictionaryOpen(false);
        }}
      />
    </AppSlate>
  );
}
