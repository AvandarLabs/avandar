import { Tabs } from "@avandar/ui";
import { useLingui } from "@lingui/react/macro";
import { NuxAnchors } from "@/components/Nux/NuxAnchors/NuxAnchors";
import { NuxEvents } from "@/components/Nux/NuxEvents/NuxEvents";
import { DatasetMetadataTabPanel } from "@/views/DataManagerApp/DatasetMetaView/DatasetMetadataTabPanel";
import css from "@/views/DataManagerApp/DatasetMetaView/DatasetMetaView.module.css";
import { DatasetSummaryView } from "@/views/DataManagerApp/DatasetMetaView/DatasetSummaryView/DatasetSummaryView";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { EditableDescriptionState } from "@/views/DataManagerApp/DatasetMetaView/DatasetMetadataTabPanel";
import type { DatasetMetaData } from "@/views/DataManagerApp/DatasetMetaView/useDatasetMetaData";
import type { ReactNode } from "react";

const DATASET_TAB_IDS = ["dataset-metadata", "dataset-summary"] as const;

/** Active tab key inside `DatasetMetaView`. */
export type DatasetTabId = (typeof DATASET_TAB_IDS)[number];

type Props = {
  dataset: Dataset.T;
  activeTab: DatasetTabId;
  onTabChange: (tabId: DatasetTabId) => void;
  data: DatasetMetaData;
  descriptionField: EditableDescriptionState;
};

/** Metadata and Data Summary tab strip and panels for `DatasetMetaView`. */
export function DatasetMetaTabs(props: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const { dataset, activeTab, data, descriptionField } = props;
  const isSummaryReady =
    !data.isLoadingFullDataset &&
    Boolean(data.previewData && data.datasetColumns);
  const metadataPanel = (
    <DatasetMetadataTabPanel data={data} descriptionField={descriptionField} />
  );
  const summaryPanel = isSummaryReady ? (
    <DatasetSummaryView
      datasetId={dataset.id}
      columnCodesByName={data.columnCodes.byColumnName}
    />
  ) : null;

  return (
    <Tabs
      tabIds={DATASET_TAB_IDS}
      value={activeTab}
      classNames={{ list: css.datasetMetaViewTabList }}
      renderTabHeader={{
        "dataset-metadata": t`Metadata`,
        // The onboarding tutorial's first payoff points to the TAB itself.
        "dataset-summary": (
          <span {...NuxAnchors.props(NuxAnchors.ids.datasetSummaryTab)}>
            {t`Data Summary`}
          </span>
        ),
      }}
      renderTabPanel={{
        "dataset-metadata": () => {
          return metadataPanel;
        },
        "dataset-summary": () => {
          return summaryPanel;
        },
      }}
      onTabChange={(tabId) => {
        props.onTabChange(tabId);
        if (tabId === "dataset-summary") {
          NuxEvents.emit("dataset.summaryOpened", { datasetId: dataset.id });
        }
      }}
    />
  );
}
