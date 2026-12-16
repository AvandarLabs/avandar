import { Tabs } from "@avandar/ui";
import { useLingui } from "@lingui/react/macro";
import { useState } from "react";
import { DataCatalogSearchField } from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogSearchField/DataCatalogSearchField";
import { DataCatalogView } from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogView";
import { DataImportConnectorsPanel } from "@/views/DataManagerApp/DataImportView/DataImportTabs/DataImportConnectorsPanel";
import css from "@/views/DataManagerApp/DataImportView/DataImportTabs/DataImportTabs.module.css";
import { ManualUploadView } from "@/views/DataManagerApp/DataImportView/ManualUploadView/ManualUploadView";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { Dispatch, SetStateAction } from "react";

/** The import flows, in the order their tabs appear. */
export type DataImportTabId =
  | "upload-view"
  | "connectors-view"
  | "open-data-catalog";

const DATA_IMPORT_TAB_IDS = [
  "upload-view",
  "connectors-view",
  "open-data-catalog",
] as const;

const DATA_IMPORT_TABS_CLASS_NAMES = {
  root: css.dataImportTabs,
  list: css.dataImportTabsList,
  panel: css.dataImportTabsPanel,
};

type Props = {
  isAddAllowed: boolean;

  /**
   * When set, the import sub-views skip their default post-save navigation
   * and call this callback with the newly saved dataset instead.
   */
  onSaveSuccess?: (dataset: Dataset.T) => void;

  /**
   * Fires when the user switches flows. The open data catalog fills the
   * height it is given, so a host uses this to give it a definite height
   * while that tab is showing.
   */
  onTabChange?: (tabId: DataImportTabId) => void;
};

type UseDataImportTabStateResult = {
  activeTabId: DataImportTabId;
  onSelectTab: (tabId: DataImportTabId) => void;
  search: string;
  setSearch: Dispatch<SetStateAction<string>>;
  isCatalogEmpty: boolean;
  setIsCatalogEmpty: Dispatch<SetStateAction<boolean>>;
};

function useDataImportTabState(
  onTabChange?: (tabId: DataImportTabId) => void,
): UseDataImportTabStateResult {
  const [activeTabId, setActiveTabId] =
    useState<DataImportTabId>("upload-view");
  const [search, setSearch] = useState("");
  const [isCatalogEmpty, setIsCatalogEmpty] = useState(false);

  return {
    activeTabId,
    onSelectTab: (tabId) => {
      setActiveTabId(tabId);
      onTabChange?.(tabId);
    },
    search,
    setSearch,
    isCatalogEmpty,
    setIsCatalogEmpty,
  };
}

function useDataImportTabHeaders(): Record<DataImportTabId, string> {
  const { t } = useLingui();
  return {
    "upload-view": t`Upload`,
    "connectors-view": t`Connectors`,
    "open-data-catalog": t`Open data`,
  };
}

/**
 * The three import flows (manual upload, connectors, open data catalog)
 * wrapped in tabs. Shared between the standalone DataImportView page and
 * the Data Explorer's "Open" drawer.
 */
export function DataImportTabs(props: Props): JSX.Element {
  const tabHeaders = useDataImportTabHeaders();
  const state = useDataImportTabState(props.onTabChange);
  const catalogSearch =
    state.activeTabId === "open-data-catalog" && !state.isCatalogEmpty ? (
      <DataCatalogSearchField
        className={css.dataImportTabsSearch}
        value={state.search}
        onChange={state.setSearch}
      />
    ) : undefined;

  return (
    <Tabs
      value={state.activeTabId}
      tabIds={DATA_IMPORT_TAB_IDS}
      classNames={DATA_IMPORT_TABS_CLASS_NAMES}
      onTabChange={state.onSelectTab}
      listRightSection={catalogSearch}
      renderTabHeader={tabHeaders}
      renderTabPanel={{
        "upload-view": () => {
          return <ManualUploadView onSaveSuccess={props.onSaveSuccess} />;
        },
        "connectors-view": () => {
          return (
            <DataImportConnectorsPanel onSaveSuccess={props.onSaveSuccess} />
          );
        },
        "open-data-catalog": () => {
          return (
            <DataCatalogView
              isAddAllowed={props.isAddAllowed}
              onSaveSuccess={props.onSaveSuccess}
              search={state.search}
              onSearchChange={state.setSearch}
              onCatalogEmptyChange={state.setIsCatalogEmpty}
            />
          );
        },
      }}
    />
  );
}
