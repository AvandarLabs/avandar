import { Tabs } from "@avandar/ui";
import { useLingui } from "@lingui/react/macro";
import { clsx } from "clsx";
import { ImportDatasetView } from "@/views/DataExplorerApp/OpenDatasetDrawer/ImportDatasetView";
import css from "@/views/DataExplorerApp/OpenDatasetDrawer/OpenDatasetModal.module.css";
import { SavedDatasetsView } from "@/views/DataExplorerApp/OpenDatasetDrawer/SavedDatasetsView";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { OpenDatasetInfo } from "@/views/DataExplorerApp/DataExplorerStateManager/DataExplorerAppState.types";
import type { DataImportTabId } from "@/views/DataManagerApp/DataImportView/DataImportTabs/DataImportTabs";
import type { ReactNode } from "react";

type Props = {
  indicatorRemountKey: number;
  isShowingCatalog: boolean;
  onModalTabChange: (tabId: "saved" | "import") => void;
  onImportTabChange: (tabId: DataImportTabId) => void;
  onOpen: (info: OpenDatasetInfo, rawSql: string) => void;
  onImportSaved: (dataset: Dataset.T) => void;
};

const OPEN_DATASET_TABS = ["saved", "import"] as const;

function _getTabsClassNames(
  isShowingCatalog: boolean,
): { root: string | undefined; panel: string | undefined } | undefined {
  return isShowingCatalog
    ? { root: css.tabsFill, panel: css.tabsFillPanel }
    : undefined;
}

function _getImportPanelClassName(isShowingCatalog: boolean): string {
  return clsx(
    css.tabPanel,
    css.importPanel,
    isShowingCatalog && css.importPanelFill,
  );
}

/** Saved-datasets and import tabs inside the Open Dataset modal. */
export function OpenDatasetModalTabs(props: Props): ReactNode {
  const { t } = useLingui();
  const { isShowingCatalog } = props;
  return (
    <div className={clsx(css.body, isShowingCatalog && css.bodyFill)}>
      <Tabs
        indicatorRemountKey={props.indicatorRemountKey}
        tabIds={OPEN_DATASET_TABS}
        onTabChange={props.onModalTabChange}
        classNames={_getTabsClassNames(isShowingCatalog)}
        renderTabHeader={{
          saved: t`Saved datasets`,
          import: t`Import dataset`,
        }}
        renderTabPanel={{
          saved: () => {
            return (
              <div className={css.tabPanel}>
                <SavedDatasetsView onOpen={props.onOpen} />
              </div>
            );
          },
          import: () => {
            return (
              <div className={_getImportPanelClassName(isShowingCatalog)}>
                <ImportDatasetView
                  onSaveSuccess={props.onImportSaved}
                  onTabChange={props.onImportTabChange}
                />
              </div>
            );
          },
        }}
      />
    </div>
  );
}
