import { useEffect, useState } from "react";
import { AppView } from "@/components/layouts/AppView/AppView";
import { AppViewBody } from "@/components/layouts/AppView/AppViewBody/AppViewBody";
import { DatasetMetaHeader } from "@/views/DataManagerApp/DatasetMetaView/DatasetMetaHeader";
import { DatasetMetaRail } from "@/views/DataManagerApp/DatasetMetaView/DatasetMetaRail";
import { DatasetMetaTabs } from "@/views/DataManagerApp/DatasetMetaView/DatasetMetaTabs";
import { ActiveColumnContext } from "@/views/DataManagerApp/DatasetMetaView/DatasetSummaryView/ActiveColumnContext";
import { useDatasetMetaData } from "@/views/DataManagerApp/DatasetMetaView/useDatasetMetaData";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { EditableDescriptionState } from "@/views/DataManagerApp/DatasetMetaView/DatasetMetadataTabPanel";
import type { DatasetTabId } from "@/views/DataManagerApp/DatasetMetaView/DatasetMetaTabs";
import type { DatasetMetaData } from "@/views/DataManagerApp/DatasetMetaView/useDatasetMetaData";
import type { ReactNode } from "react";

type Props = {
  dataset: Dataset.T;
};

function useEditableDescription(
  dataset: Dataset.T,
  updateDataset: DatasetMetaData["updateDataset"],
): EditableDescriptionState {
  const [description, setDescription] = useState(dataset.description ?? "");
  useEffect(() => {
    setDescription(dataset.description ?? "");
  }, [dataset.description, dataset.id]);

  return {
    description,
    onChange: setDescription,
    onSave: (newDescription) => {
      updateDataset({
        id: dataset.id,
        data: {
          description:
            newDescription.trim() === "" ? undefined : newDescription,
        },
      });
    },
    onCancel: () => {
      setDescription(dataset.description ?? "");
    },
  };
}

/**
 * Everything Avandar knows about one dataset.
 *
 * The layout follows the frame every detail view in the app uses: a header
 * band naming the record and stating the handful of facts that identify it,
 * a rail carrying reference material, and a content column that holds only
 * what the user came to read. What lives in the rail changes with the tab:
 * how the file was parsed while reading metadata, the column outline while
 * reading the summary.
 */
export function DatasetMetaView({ dataset }: Readonly<Props>): ReactNode {
  const [activeTab, setActiveTab] = useState<DatasetTabId>("dataset-metadata");
  const [activeColumnName, setActiveColumnName] = useState<string>();
  const data = useDatasetMetaData(dataset);
  const descriptionField = useEditableDescription(dataset, data.updateDataset);
  const onSaveName = (newName: string): void => {
    data.updateDataset({ id: dataset.id, data: { name: newName.trim() } });
  };

  return (
    <AppView>
      <DatasetMetaHeader
        dataset={dataset}
        source={data.datasetWithColumnsAndSource.source}
        canToggleOfflineOnly={data.canToggleOfflineOnly}
        datasetMeta={data.datasetMeta}
        isLoadingDatasetMeta={data.isLoadingDatasetMeta}
        numColumns={data.numColumns}
        isUpdatePending={data.isUpdatePending}
        onSaveName={onSaveName}
      />

      <ActiveColumnContext.Provider value={setActiveColumnName}>
        <AppViewBody
          rail={
            <DatasetMetaRail
              dataset={dataset}
              activeTab={activeTab}
              activeColumnName={activeColumnName}
              data={data}
            />
          }
        >
          <DatasetMetaTabs
            dataset={dataset}
            activeTab={activeTab}
            onTabChange={setActiveTab}
            data={data}
            descriptionField={descriptionField}
          />
        </AppViewBody>
      </ActiveColumnContext.Provider>
    </AppView>
  );
}
