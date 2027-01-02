import { useState } from "react";
import { AppView } from "@/components/layouts/AppView/AppView";
import { AppViewBody } from "@/components/layouts/AppView/AppViewBody/AppViewBody";
import { DatasetMetaHeader } from "@/views/DataManagerApp/DatasetMetaView/DatasetMetaHeader";
import { DatasetMetaRail } from "@/views/DataManagerApp/DatasetMetaView/DatasetMetaRail";
import { DatasetMetaTabs } from "@/views/DataManagerApp/DatasetMetaView/DatasetMetaTabs";
import { ActiveColumnContext } from "@/views/DataManagerApp/DatasetMetaView/DatasetSummaryView/ActiveColumnContext";
import { useDatasetFieldDraft } from "@/views/DataManagerApp/DatasetMetaView/useDatasetFieldDraft";
import { useDatasetMetaData } from "@/views/DataManagerApp/DatasetMetaView/useDatasetMetaData";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { EditableDescriptionState } from "@/views/DataManagerApp/DatasetMetaView/DatasetMetadataTabPanel";
import type { DatasetTabId } from "@/views/DataManagerApp/DatasetMetaView/DatasetMetaTabs";
import type { DatasetMetaData } from "@/views/DataManagerApp/DatasetMetaView/useDatasetMetaData";
import type { ReactNode } from "react";

type Props = {
  /** The dataset as the page loaded it. */
  dataset: Dataset.T;
};

/**
 * Holds the dataset as the person sees it: the loaded one, and after a save the
 * record that the save returned. Every edit and delete of the page names this
 * record. Naming the loaded one again would make the person's own first save
 * look like a change by somebody else.
 */
function useSeenDataset(loadedDataset: Dataset.T): {
  seenDataset: Dataset.T;
  onDatasetSaved: (savedDataset: Dataset.T) => void;
} {
  const [lastSave, setLastSave] = useState<{
    loadedDataset: Dataset.T;
    savedDataset: Dataset.T;
  }>();
  return {
    // A dataset that is loaded after the save is newer than what it returned.
    seenDataset:
      lastSave?.loadedDataset === loadedDataset
        ? lastSave.savedDataset
        : loadedDataset,
    onDatasetSaved: (savedDataset) => {
      setLastSave({ loadedDataset, savedDataset });
    },
  };
}

function useEditableDescription({
  dataset,
  updateDataset,
}: {
  dataset: Dataset.T;
  updateDataset: DatasetMetaData["updateDataset"];
}): EditableDescriptionState {
  const { text, seenDataset, onChange, clearDraft } = useDatasetFieldDraft({
    dataset,
    field: "description",
  });

  return {
    description: text,
    onChange,
    onCancel: clearDraft,
    onSave: (newDescription) => {
      updateDataset(
        {
          from: seenDataset,
          data: {
            description:
              newDescription.trim() === "" ? undefined : newDescription,
          },
        },
        { onSettled: clearDraft },
      );
    },
  };
}

/** Loads the page's data for the record that the person last saw. */
function useSeenDatasetMetaData(loadedDataset: Dataset.T): {
  dataset: Dataset.T;
  data: DatasetMetaData;
} {
  const { seenDataset: dataset, onDatasetSaved } =
    useSeenDataset(loadedDataset);
  const data = useDatasetMetaData({ dataset, onDatasetSaved });
  return { dataset, data };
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
export function DatasetMetaView({
  dataset: loadedDataset,
}: Readonly<Props>): ReactNode {
  const [activeTab, setActiveTab] = useState<DatasetTabId>("dataset-metadata");
  const [activeColumnName, setActiveColumnName] = useState<string>();
  const { dataset, data } = useSeenDatasetMetaData(loadedDataset);
  const descriptionField = useEditableDescription({
    dataset,
    updateDataset: data.updateDataset,
  });

  return (
    <AppView>
      <DatasetMetaHeader
        dataset={dataset}
        cloudSync={data.cloudSync}
        datasetMeta={data.datasetMeta}
        isLoadingDatasetMeta={data.isLoadingDatasetMeta}
        numColumns={data.numColumns}
        isUpdatePending={data.isUpdatePending}
        updateDataset={data.updateDataset}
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
